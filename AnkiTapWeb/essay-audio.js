(() => {
  const SETTINGS_KEY = "ankitap.essay.audio.settings.v1";
  const WAIT_DEFAULT_MIGRATION_KEY = "ankitap.essay.audio.wait-default.v2";
  const POSITION_KEY = "ankitap.essay.audio.position.v1";
  const defaults = {
    method: "both", answerWait: 5, gap: 3, rate: 1,
    questionRepeat: 1, answerRepeat: 1, order: "existing",
    lang: "ja", voiceURI: "", loop: false
  };
  const fields = {
    method: "essayAudioMethod", answerWait: "essayAudioAnswerWait", gap: "essayAudioGap",
    rate: "essayAudioRate", questionRepeat: "essayAudioQuestionRepeat",
    answerRepeat: "essayAudioAnswerRepeat", order: "essayAudioOrder",
    lang: "essayAudioLang", voiceURI: "essayAudioVoice", loop: "essayAudioLoop"
  };

  function stored(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; }
    catch { return fallback; }
  }

  function clamp(value, min, max, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
  }

  window.createEssayAudioController = bridge => {
    const el = Object.fromEntries(Object.entries({
      panel: "essayAudioPanel", visual: "essayVisualMode", audio: "essayAudioMode",
      counter: "essayAudioCounter", status: "essayAudioStatus", countdown: "essayAudioCountdown",
      progress: "essayAudioProgress", meta: "essayAudioMeta", question: "essayAudioQuestion",
      answerSection: "essayAudioAnswerSection", answer: "essayAudioAnswer",
      warning: "essayAudioWarning", play: "essayAudioPlay", pause: "essayAudioPause",
      resume: "essayAudioResume", stop: "essayAudioStop", previous: "essayAudioPrevious",
      next: "essayAudioNext", replay: "essayAudioReplay", answerNow: "essayAudioAnswerNow",
      favorite: "essayAudioFavorite", settings: "essayAudioSettings"
    }).map(([key, id]) => [key, document.getElementById(id)]));
    const inputs = Object.fromEntries(Object.entries(fields).map(([key, id]) => [key, document.getElementById(id)]));
    const speech = window.createEssaySpeech();
    const saved = stored(SETTINGS_KEY, {});
    const settings = { ...defaults, ...saved };
    try {
      if (!localStorage.getItem(WAIT_DEFAULT_MIGRATION_KEY)) {
        if (saved.answerWait === 10) {
          settings.answerWait = 5;
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        }
        localStorage.setItem(WAIT_DEFAULT_MIGRATION_KEY, "5");
      }
    } catch (error) { console.warn("回答待機の初期値を更新できません", error); }
    const bounds = { answerWait: [0, 60], gap: [0, 30], rate: [0.5, 2], questionRepeat: [1, 3], answerRepeat: [1, 3] };
    for (const [key, [min, max]] of Object.entries(bounds)) settings[key] = clamp(settings[key], min, max, defaults[key]);
    const state = {
      active: false, queue: [], index: 0, running: false, paused: false,
      stage: "stopped", count: 0, answerVisible: false, serial: 0, timer: null, ticker: null,
      deadline: 0, remaining: 0, afterWait: null, pendingEnd: null,
      warning: "", loading: false
    };

    const card = () => state.queue[state.index];
    const scope = () => JSON.stringify(bridge.scope());
    const savePosition = () => {
      try {
        localStorage.setItem(POSITION_KEY, JSON.stringify({
          scope: scope(), cardId: card()?.id || "",
          order: settings.order, ids: settings.order === "random" ? state.queue.map(item => item.id) : []
        }));
      } catch (error) { console.warn("読み上げ位置を保存できません", error); }
    };
    const saveSettings = () => {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
      catch (error) { console.warn("読み上げ設定を保存できません", error); }
    };

    function clearWait() {
      clearTimeout(state.timer);
      clearInterval(state.ticker);
      state.timer = state.ticker = null;
      state.afterWait = null;
      state.remaining = 0;
    }

    function cancel() {
      state.serial += 1;
      speech.stop();
      clearWait();
      state.running = false;
      state.paused = false;
      state.stage = "stopped";
      state.count = 0;
      state.answerVisible = false;
      state.pendingEnd = null;
      state.loading = false;
      render();
    }

    function setQueue(cards) {
      const previousId = card()?.id;
      cancel();
      const position = stored(POSITION_KEY, {});
      state.queue = [...cards];
      if (settings.order === "random") {
        if (position.scope === scope() && position.order === "random" && Array.isArray(position.ids)) {
          const rank = new Map(position.ids.map((id, index) => [id, index]));
          state.queue.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
          const newCards = state.queue.filter(item => !rank.has(item.id));
          for (let i = newCards.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [newCards[i], newCards[j]] = [newCards[j], newCards[i]];
          }
          const oldCards = state.queue.filter(item => rank.has(item.id));
          state.queue = oldCards.concat(newCards);
        } else {
          for (let i = state.queue.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [state.queue[i], state.queue[j]] = [state.queue[j], state.queue[i]];
          }
        }
      }
      const resumeId = previousId && state.queue.some(item => item.id === previousId) ? previousId
        : position.scope === scope() && position.order === settings.order ? position.cardId : "";
      state.index = Math.max(0, state.queue.findIndex(item => item.id === resumeId));
      savePosition();
      render();
    }

    function render() {
      const item = card();
      el.counter.textContent = `${item ? state.index + 1 : 0} / ${state.queue.length}`;
      el.progress.max = Math.max(1, state.queue.length);
      el.progress.value = item ? state.index + 1 : 0;
      el.meta.textContent = item ? `${bridge.meta(item)} · ${item.category}` : "";
      el.question.replaceChildren();
      if (item) bridge.renderText(el.question, item[`question_${settings.lang}`] || item.question_ja || "問題文未登録");
      else el.question.textContent = "条件に合う問題がありません。";
      const showAnswer = item && state.answerVisible;
      el.answerSection.classList.toggle("hidden", !showAnswer);
      if (showAnswer) bridge.renderText(el.answer, item[`answer_${settings.lang}`] || item.answer_ja || "模範解答未登録");
      else el.answer.replaceChildren();
      const labels = { stopped: "停止中", done: "再生完了", question: "問題を読み上げ中", think: "回答待機中",
        answer: "模範解答を読み上げ中", gap: "次の問題まで待機中" };
      el.status.textContent = state.loading ? "カードを更新中" : state.paused ? `一時停止 · ${labels[state.stage]}` : labels[state.stage];
      el.countdown.textContent = state.timer || state.paused && state.afterWait
        ? `残り ${Math.ceil(state.remaining / 1000)} 秒` : "";
      el.warning.textContent = state.warning;
      el.warning.classList.toggle("hidden", !state.warning);
      el.play.disabled = !item || state.running || state.loading || !speech.available;
      el.pause.disabled = !state.running || state.paused;
      el.resume.disabled = !state.running || !state.paused;
      el.stop.disabled = !state.running && !state.loading;
      el.previous.disabled = !item || state.index === 0;
      el.next.disabled = !item || state.index === state.queue.length - 1 && !settings.loop;
      el.replay.disabled = !item || !speech.available;
      el.answerNow.disabled = !item || !speech.available;
      el.favorite.disabled = !item;
      el.favorite.textContent = item && bridge.isFavorite(item.id) ? "★" : "☆";
      el.favorite.setAttribute("aria-pressed", String(Boolean(item && bridge.isFavorite(item.id))));
      el.favorite.setAttribute("aria-label", item && bridge.isFavorite(item.id) ? "お気に入りを解除" : "お気に入りに登録");
    }

    function wait(seconds, stage, next) {
      state.stage = stage;
      state.remaining = seconds * 1000;
      state.deadline = performance.now() + state.remaining;
      state.afterWait = next;
      if (state.remaining <= 0) {
        render();
        const serial = state.serial;
        state.timer = setTimeout(() => {
          if (serial !== state.serial || state.paused) return;
          clearWait();
          next();
        }, 0);
        return;
      }
      resumeWait();
    }

    function resumeWait() {
      state.deadline = performance.now() + state.remaining;
      const serial = state.serial;
      state.timer = setTimeout(() => {
        if (serial !== state.serial) return;
        const next = state.afterWait;
        clearWait();
        next?.();
      }, state.remaining);
      state.ticker = setInterval(() => {
        state.remaining = Math.max(0, state.deadline - performance.now());
        el.countdown.textContent = `残り ${Math.ceil(state.remaining / 1000)} 秒`;
      }, 100);
      render();
    }

    function speak(stage) {
      if (!state.running || !card()) return;
      state.stage = stage;
      if (stage === "answer") state.answerVisible = true;
      state.count += 1;
      const serial = state.serial;
      const field = stage === "question" ? "question" : "answer";
      let text = card()[`${field}_${settings.lang}`];
      let lang = settings.lang;
      if (!text) {
        text = card()[`${field}_ja`];
        lang = "ja";
        state.warning = `${card().id}: ${settings.lang === "en" ? "英語の" : ""}${field === "question" ? "問題文" : "模範解答"}が未登録のため、日本語を読み上げます。`;
      }
      if (!text) { state.warning = `${card().id}: 読み上げる文章がありません。`; cancel(); render(); return; }
      render();
      try {
        speech.speak(text, {
          lang, rate: settings.rate, voiceURI: settings.voiceURI,
          onEnd: () => {
            if (serial !== state.serial || !state.running) return;
            const finish = () => {
              const limit = stage === "question" ? settings.questionRepeat : settings.answerRepeat;
              if (state.count < limit) { speak(stage); return; }
              state.count = 0;
              if (stage === "question" && settings.method === "both") wait(settings.answerWait, "think", () => speak("answer"));
              else wait(settings.gap, "gap", advance);
            };
            if (state.paused) state.pendingEnd = finish;
            else finish();
          },
          onError: event => {
            if (serial !== state.serial) return;
            const detail = event.error || "音声合成エラー";
            cancel();
            state.warning = `読み上げを停止しました: ${detail}`;
            render();
          }
        });
      } catch (error) {
        cancel();
        state.warning = `読み上げを開始できません: ${error.message}`;
        render();
      }
    }

    function begin() {
      if (!card()) { cancel(); return; }
      state.running = true;
      state.paused = false;
      state.count = 0;
      state.answerVisible = false;
      state.warning = "";
      savePosition();
      speak(settings.method === "answer" ? "answer" : "question");
    }

    function advance() {
      if (state.index + 1 >= state.queue.length) {
        if (!settings.loop) {
          const showAnswer = state.answerVisible;
          cancel();
          state.answerVisible = showAnswer;
          state.stage = "done";
          render();
          return;
        }
        state.index = 0;
      } else state.index += 1;
      savePosition();
      begin();
    }

    async function play() {
      if (state.running || state.loading || !card()) return;
      if (!speech.available) { state.warning = "このブラウザは音声合成に対応していません。"; render(); return; }
      speech.resume();
      const serial = ++state.serial;
      state.loading = true;
      state.warning = "";
      render();
      try {
        const cards = await bridge.refreshCards();
        if (serial !== state.serial || !state.active) return;
        setQueue(cards);
        begin();
      } catch (error) {
        if (serial !== state.serial) return;
        state.loading = false;
        state.warning = `カードの更新に失敗しました: ${error.message}`;
        render();
      }
    }

    function pause() {
      if (!state.running || state.paused) return;
      state.paused = true;
      if (state.timer) {
        state.remaining = Math.max(0, state.deadline - performance.now());
        clearTimeout(state.timer);
        clearInterval(state.ticker);
        state.timer = state.ticker = null;
      } else speech.pause();
      render();
    }

    function resume() {
      if (!state.running || !state.paused) return;
      state.paused = false;
      if (state.afterWait) resumeWait();
      else if (state.pendingEnd) {
        const finish = state.pendingEnd;
        state.pendingEnd = null;
        finish();
      } else speech.resume();
      render();
    }

    function jump(delta) {
      const next = state.index + delta;
      if (next < 0 || next >= state.queue.length && !settings.loop) return;
      const wasRunning = state.running;
      cancel();
      state.index = next >= state.queue.length ? 0 : next;
      savePosition();
      if (wasRunning) begin();
      else render();
    }

    function restart(answerOnly = false) {
      if (!card()) return;
      cancel();
      state.running = true;
      state.warning = "";
      speak(answerOnly ? "answer" : settings.method === "answer" ? "answer" : "question");
    }

    function show(active) {
      state.active = active;
      if (!active) cancel();
      el.panel.classList.toggle("hidden", !active);
      el.visual.setAttribute("aria-pressed", String(!active));
      el.audio.setAttribute("aria-pressed", String(active));
      document.getElementById("essayView").classList.toggle("essay-audio-mode", active);
      render();
    }

    function refreshVoices() {
      const selected = settings.voiceURI;
      const voices = speech.voices().filter(voice => voice.lang.toLowerCase().startsWith(settings.lang));
      const preferred = speech.preferredVoice(settings.lang);
      const automaticLabel = preferred ? `おすすめ: ${preferred.name} (${preferred.lang})` : "端末標準";
      inputs.voiceURI.replaceChildren(new Option(automaticLabel, ""), ...voices.map(voice => new Option(`${voice.name} (${voice.lang})`, voice.voiceURI)));
      if (!voices.some(voice => voice.voiceURI === selected)) settings.voiceURI = "";
      inputs.voiceURI.value = settings.voiceURI;
    }

    for (const [key, input] of Object.entries(inputs)) {
      if (input.type === "checkbox") input.checked = settings[key];
      else input.value = settings[key];
      const update = () => {
        if (input.type === "number" && input.value === "") return;
        if (state.running) cancel();
        settings[key] = key === "loop" ? input.checked : bounds[key]
          ? clamp(input.value, ...bounds[key], defaults[key]) : input.value;
        if (input.type !== "checkbox") input.value = settings[key];
        if (key === "lang") { settings.voiceURI = ""; refreshVoices(); }
        if (key === "order") setQueue(bridge.queue());
        saveSettings();
        render();
      };
      input.addEventListener("change", update);
      if (input.type === "number") input.addEventListener("input", update);
    }
    speech.onVoicesChanged(refreshVoices);
    refreshVoices();
    el.visual.addEventListener("click", () => show(false));
    el.audio.addEventListener("click", () => show(true));
    el.play.addEventListener("click", play);
    el.pause.addEventListener("click", pause);
    el.resume.addEventListener("click", resume);
    el.stop.addEventListener("click", cancel);
    el.previous.addEventListener("click", () => jump(-1));
    el.next.addEventListener("click", () => jump(1));
    el.replay.addEventListener("click", () => restart());
    el.answerNow.addEventListener("click", () => restart(true));
    el.favorite.addEventListener("click", () => { if (card()) bridge.toggleFavorite(card().id); });
    render();
    return { setQueue, stop: cancel, leave: () => show(false), render };
  };
})();
