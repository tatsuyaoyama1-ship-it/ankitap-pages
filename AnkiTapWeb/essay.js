(() => {
  const DATA_URL = assetUrl("data/denken2_essay_cards.tsv");
  const SETTINGS_KEY = "ankitap.essay.settings.v1";
  const FAVORITES_KEY = "ankitap.essay.favorites.v1";
  const BOOK_LABELS = { koredake_power_essay: "これだけ電力・管理 論説編" };
  const defaults = {
    mode: "manual", questionLang: "ja", answerLang: "ja",
    subject: "", source: "", chapter: "", section: "", category: "",
    order: "registered", favoriteOnly: false,
    answerStyle: "detail", questionSeconds: 5, shortSeconds: 5,
    detailSeconds: 10, repeat: false
  };
  const el = {};
  let audioController = null;
  const study = {
    cards: [], queue: [], index: 0, phases: new Map(), favorites: new Set(),
    settings: { ...defaults }, active: false, running: false, paused: false,
    remainingMs: 0, deadline: 0, interval: null, loadId: 0, message: ""
  };

  function readJSON(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value && typeof value === "object" ? value : fallback;
    } catch (error) {
      console.warn(`保存設定を読み込めません: ${key}`, error);
      return fallback;
    }
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(study.settings)); }
    catch (error) { console.warn("論説暗記の設定を保存できません", error); }
  }

  function saveFavorites() {
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify([...study.favorites])); }
    catch (error) { console.warn("論説暗記のお気に入りを保存できません", error); }
  }

  function clampSeconds(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(1, Math.min(60, Math.round(number))) : 5;
  }

  function parseCards(text) {
    const rows = parseDelimited(text.replace(/\r\n?/g, "\n"), "\t");
    const header = (rows.shift() || []).map(normalizeHeader);
    const required = ["id", "subject", "category", "question_ja", "answer_ja", "question_en", "answer_en", "tags", "source", "enabled"];
    if (required.some(name => !header.includes(name))) throw new Error("論説TSVの必須列が不足しています。");
    const ids = new Set();
    return rows.map((row, index) => {
      if (row.length !== header.length) throw new Error(`論説TSV ${index + 2}行目の列数が一致しません。引用符とタブを確認してください。`);
      const card = Object.fromEntries(header.map((name, column) => [name, row[column].trim()]));
      if (!card.id || ids.has(card.id)) throw new Error(`論説TSV ${index + 2}行目のIDが空または重複しています: ${card.id}`);
      ids.add(card.id);
      return card;
    }).filter(card => ["1", "true", "yes"].includes(card.enabled.toLowerCase()));
  }

  function current() { return study.queue[study.index]; }

  function phase() { return study.phases.get(current()?.id) || "question"; }

  function firstAnswerPhase() { return study.settings.answerStyle === "detail" ? "detail" : "short"; }

  function nextPhase() {
    if (phase() === "question") return firstAnswerPhase();
    if (phase() === "short" && study.settings.answerStyle === "step") return "detail";
    return null;
  }

  function showNextPhase() {
    const next = nextPhase();
    if (!next || !current()) return false;
    study.phases.set(current().id, next);
    render();
    return true;
  }

  function sourceGroup(card) {
    if (card.source_type === "reference_book") return card.book_id;
    if (card.source_type === "past_exam" || /^(h\d+|r\d+)_/.test(card.source)) return "past_exam";
    return "existing";
  }

  function matchesBookFilters(card) {
    return (!study.settings.source || sourceGroup(card) === study.settings.source) &&
      (!study.settings.chapter || card.book_chapter === study.settings.chapter) &&
      (!study.settings.section || card.book_section === study.settings.section);
  }

  function populateBookFilters() {
    const isBook = study.settings.source === "koredake_power_essay";
    el.bookFilters.classList.toggle("hidden", !isBook);
    if (!isBook) {
      study.settings.chapter = "";
      study.settings.section = "";
    }
    const bookCards = study.cards.filter(card => sourceGroup(card) === study.settings.source &&
      (!study.settings.subject || card.subject === study.settings.subject));
    const chapters = [...new Set(bookCards.map(card => card.book_chapter).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
    if (!chapters.includes(study.settings.chapter)) study.settings.chapter = "";
    el.chapter.replaceChildren(new Option("すべて", ""), ...chapters.map(value => new Option(`第${value}章`, value)));
    el.chapter.value = study.settings.chapter;
    const sections = [...new Map(bookCards.filter(card => !study.settings.chapter || card.book_chapter === study.settings.chapter)
      .map(card => [card.book_section, card.book_section_title])).entries()];
    sections.sort((a, b) => {
      const [aChapter, aSection] = a[0].split("-").map(Number);
      const [bChapter, bSection] = b[0].split("-").map(Number);
      return aChapter - bChapter || aSection - bSection;
    });
    if (!sections.some(([value]) => value === study.settings.section)) study.settings.section = "";
    el.section.replaceChildren(new Option("すべて", ""), ...sections.map(([value, title]) => new Option(`${value} ${title}`, value)));
    el.section.value = study.settings.section;
  }

  function populateCategories() {
    const categories = [...new Set(study.cards.filter(card =>
      (!study.settings.subject || card.subject === study.settings.subject) && matchesBookFilters(card)
    ).map(card => card.category))].sort((a, b) => a.localeCompare(b, "ja"));
    el.category.replaceChildren(new Option("すべて", ""), ...categories.map(value => new Option(value, value)));
    if (!categories.includes(study.settings.category)) study.settings.category = "";
    el.category.value = study.settings.category;
  }

  function bookPosition(card) {
    if (card.source_type !== "reference_book") return [1, 0, 0, 0, 0];
    const sectionNumber = Number((card.book_section || "").split("-")[1]);
    return [0, Number(card.book_chapter), sectionNumber, Number(card.section_order), Number(card.book_order)]
      .map(value => Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER);
  }

  function cardMeta(card) {
    if (card.source_type === "reference_book") {
      return `${BOOK_LABELS[card.book_id] || card.book_id} · ${card.book_section} ${card.book_section_title}`;
    }
    return card.source || "既存の暗記カード";
  }

  function renderCardList() {
    const items = document.createDocumentFragment();
    study.queue.forEach((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "essay-list-item";
      const question = document.createElement("span");
      question.textContent = `${index + 1}. ${card.question_ja}`;
      const source = document.createElement("small");
      source.textContent = cardMeta(card);
      button.append(question, source);
      button.addEventListener("click", () => {
        stop();
        study.index = index;
        el.listDetails.open = false;
        render();
      });
      items.append(button);
    });
    el.cardList.replaceChildren(items);
  }

  function rebuildQueue(syncAudio = true) {
    const oldId = current()?.id;
    study.queue = study.cards.filter(card =>
      (!study.settings.subject || card.subject === study.settings.subject) &&
      matchesBookFilters(card) &&
      (!study.settings.category || card.category === study.settings.category) &&
      (!study.settings.favoriteOnly || study.favorites.has(card.id))
    );
    if (study.settings.order === "random") {
      for (let i = study.queue.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [study.queue[i], study.queue[j]] = [study.queue[j], study.queue[i]];
      }
    } else if (study.settings.order === "book") {
      study.queue.sort((a, b) => {
        const left = bookPosition(a);
        const right = bookPosition(b);
        for (let i = 0; i < left.length; i += 1) {
          if (left[i] !== right[i]) return left[i] - right[i];
        }
        return 0;
      });
    }
    study.index = Math.max(0, study.queue.findIndex(card => card.id === oldId));
    renderCardList();
    render();
    if (syncAudio) audioController?.setQueue(study.queue);
  }

  function toggleFavorite(id) {
    if (study.favorites.has(id)) study.favorites.delete(id);
    else study.favorites.add(id);
    saveFavorites();
    if (study.settings.favoriteOnly) { stop(); rebuildQueue(); }
    else { render(); audioController?.render(); }
  }

  async function refreshCards() {
    const text = await fetchTextFromUrls([DATA_URL], "denken2_essay_cards.tsv");
    if (!study.active) throw new Error("学習画面を閉じました。");
    study.cards = parseCards(text);
    let favoritesChanged = false;
    for (const card of study.cards) {
      for (const oldId of (card.replaces_ids || "").split("|").filter(Boolean)) {
        if (!study.favorites.delete(oldId)) continue;
        study.favorites.add(card.id);
        favoritesChanged = true;
      }
    }
    if (favoritesChanged) saveFavorites();
    populateBookFilters();
    populateCategories();
    rebuildQueue(false);
    return study.queue;
  }

  function renderText(target, value) {
    target.replaceChildren();
    const normalized = value.replace(/\\(\[|\()([\s\S]*?)\\(\]|\))/g, (match, open, expression, close) => {
      if ((open === "[" && close !== "]") || (open === "(" && close !== ")")) return match;
      return `\\${open}${expression.replace(/\n/g, " ")}\\${close}`;
    });
    const lines = normalized.split("\n");
    let list = null;
    let paragraph = [];
    const flush = () => {
      if (!paragraph.length) return;
      const p = document.createElement("p");
      p.innerHTML = mathMarkup(paragraph.join("\n"));
      target.append(p);
      paragraph = [];
    };
    for (const line of lines) {
      const bullet = line.match(/^\s*[-*・]\s+(.+)$/);
      if (bullet) {
        flush();
        if (!list) { list = document.createElement("ul"); target.append(list); }
        const item = document.createElement("li");
        item.innerHTML = mathMarkup(bullet[1]);
        list.append(item);
      } else if (!line.trim()) {
        flush();
        list = null;
      } else {
        list = null;
        paragraph.push(line);
      }
    }
    flush();
    if (window.MathJax?.typesetPromise) {
      typesetFittedMath([target]).catch(error => console.error("論説暗記のMathJaxエラー", error));
    }
  }

  function localized(card, field, lang) {
    const requested = card[`${field}_${lang}`];
    if (requested) return requested;
    study.message = `${card.id}: ${field === "question" ? "問題文" : "解答文"}の英語データがありません。日本語を表示しています。`;
    return card[`${field}_ja`] || "データ未入力";
  }

  function localizedShort(card) {
    const lang = study.settings.answerLang;
    const requested = card[`answer_${lang}_short`];
    if (requested) return requested;
    if (lang === "en" && card.answer_ja_short) {
      study.message = `${card.id}: 英語の要点解答がありません。日本語を表示しています。`;
      return card.answer_ja_short;
    }
    return "要点解答未登録";
  }

  function render() {
    if (!study.active) return;
    const card = current();
    el.counter.textContent = `${card ? study.index + 1 : 0} / ${study.queue.length}`;
    const currentPhase = phase();
    el.phase.textContent = { question: "問題表示中", short: "要点表示中", detail: "詳細表示中" }[currentPhase];
    el.autoSettings.classList.toggle("hidden", study.settings.mode !== "auto");
    el.tapArea.classList.toggle("essay-auto-active", study.settings.mode === "auto");
    el.previous.disabled = !card || study.index === 0;
    el.next.disabled = !card || (study.index === study.queue.length - 1 && !study.settings.repeat);
    el.skip.disabled = el.next.disabled;
    el.favorite.disabled = !card;
    el.favorite.textContent = card && study.favorites.has(card.id) ? "★" : "☆";
    el.favorite.setAttribute("aria-pressed", String(Boolean(card && study.favorites.has(card.id))));
    el.favorite.setAttribute("aria-label", card && study.favorites.has(card.id) ? "お気に入りを解除" : "お気に入りに登録");
    el.meta.textContent = card ? `${subjectLabels[card.subject] || card.subject} · ${card.category} · ${cardMeta(card)}` : "";
    study.message = "";
    if (card) {
      renderText(el.question, localized(card, "question", study.settings.questionLang));
      const showShort = currentPhase === "short" || (currentPhase === "detail" && study.settings.answerStyle === "step");
      const showDetail = currentPhase === "detail";
      el.shortSection.classList.toggle("hidden", !showShort);
      el.detailSection.classList.toggle("hidden", !showDetail);
      if (showShort) renderText(el.shortAnswer, localizedShort(card));
      else el.shortAnswer.replaceChildren();
      if (showDetail) renderText(el.detailAnswer, localized(card, "answer", study.settings.answerLang));
      else el.detailAnswer.replaceChildren();
      el.tapArea.setAttribute("aria-label", nextPhase() ? (currentPhase === "question" ? "解答を表示" : "詳細解答を表示") : "次の問題へ進む");
    } else {
      el.question.textContent = study.cards.length ? "条件に合う問題がありません。" : "論説問題のデータがありません。";
      el.shortSection.classList.add("hidden");
      el.detailSection.classList.add("hidden");
    }
    el.warning.textContent = study.message;
    el.warning.classList.toggle("hidden", !study.message);
    renderTimerControls();
  }

  function renderTimerControls() {
    const auto = study.settings.mode === "auto";
    el.start.disabled = !auto || !current() || study.running || document.hidden;
    el.pause.disabled = !auto || !study.running || study.paused;
    el.resume.disabled = !auto || !study.running || !study.paused || document.hidden;
    el.stop.disabled = !auto || !study.running;
    el.countdown.textContent = study.running
      ? `${study.paused ? "一時停止 · " : ""}残り ${Math.ceil(study.remainingMs / 1000)} 秒`
      : "";
  }

  function stop() {
    if (study.interval) clearInterval(study.interval);
    study.interval = null;
    study.running = false;
    study.paused = false;
    study.remainingMs = 0;
    renderTimerControls();
  }

  function duration() {
    const seconds = { question: study.settings.questionSeconds, short: study.settings.shortSeconds,
      detail: study.settings.detailSeconds }[phase()];
    return seconds * 1000;
  }

  function tick() {
    if (!study.running || study.paused || !current()) return;
    study.remainingMs = Math.max(0, study.deadline - performance.now());
    if (study.remainingMs === 0) {
      if (showNextPhase()) {
        study.remainingMs = duration();
        study.deadline = performance.now() + study.remainingMs;
      } else if (!move(1, true)) {
        stop();
        render();
        return;
      } else {
        study.remainingMs = duration();
        study.deadline = performance.now() + study.remainingMs;
      }
    }
    renderTimerControls();
  }

  function start() {
    if (!current() || study.running || document.hidden) return;
    study.running = true;
    study.paused = false;
    study.remainingMs = duration();
    study.deadline = performance.now() + study.remainingMs;
    study.interval = setInterval(tick, 100);
    renderTimerControls();
  }

  function pause() {
    if (!study.running || study.paused) return;
    study.remainingMs = Math.max(0, study.deadline - performance.now());
    study.paused = true;
    renderTimerControls();
  }

  function resume() {
    if (!study.running || !study.paused || document.hidden) return;
    study.paused = false;
    study.deadline = performance.now() + study.remainingMs;
    renderTimerControls();
  }

  function move(delta, fresh = false) {
    if (!current()) return false;
    const next = study.index + delta;
    if (next < 0) return false;
    if (next >= study.queue.length) {
      if (!study.settings.repeat) return false;
      study.index = 0;
      study.phases.clear();
    } else {
      study.index = next;
      if (fresh) study.phases.delete(current().id);
    }
    el.question.scrollTop = 0;
    el.shortAnswer.scrollTop = 0;
    el.detailAnswer.scrollTop = 0;
    render();
    return true;
  }

  function moveAndRestart(delta) {
    if (move(delta, study.settings.mode === "auto") && study.running) {
      study.remainingMs = duration();
      if (!study.paused) study.deadline = performance.now() + study.remainingMs;
      renderTimerControls();
    }
  }

  function tap() {
    if (study.settings.mode !== "manual" || !current()) return;
    if (!showNextPhase()) move(1);
  }

  function settingChanged(event) {
    const target = event.target;
    const key = target.dataset.setting;
    if (!key) return;
    const value = target.type === "checkbox" ? target.checked : target.value;
    study.settings[key] = key.endsWith("Seconds") ? clampSeconds(value) : value;
    if (key.endsWith("Seconds")) target.value = study.settings[key];
    if (key === "mode") stop();
    if (key === "answerStyle" && current()) {
      const visible = phase();
      if (visible !== "question") {
        study.phases.set(current().id, visible === "detail" && value === "step" ? "detail" : firstAnswerPhase());
      }
    }
    if (["subject", "source", "chapter", "section", "category", "order", "favoriteOnly"].includes(key)) {
      stop();
      if (key === "source") {
        study.settings.chapter = "";
        study.settings.section = "";
        if (value === "koredake_power_essay") study.settings.order = "book";
        else if (study.settings.order === "book") study.settings.order = "registered";
        el.order.value = study.settings.order;
      }
      if (key === "chapter") study.settings.section = "";
      if (["subject", "source", "chapter", "section"].includes(key)) {
        populateBookFilters();
        populateCategories();
      }
      rebuildQueue();
    } else if ((key.endsWith("Seconds") || key === "answerStyle") && study.running) {
      study.remainingMs = duration();
      if (!study.paused) study.deadline = performance.now() + study.remainingMs;
    }
    saveSettings();
    render();
  }

  async function enter() {
    stop();
    audioController?.leave();
    const loadId = ++study.loadId;
    study.active = true;
    study.cards = [];
    study.queue = [];
    study.index = 0;
    state.mode = "essay";
    hideFormulaListInterface();
    [elements.modeView, elements.categoryView, elements.pastBrowseView, elements.pastFilterView,
      elements.studyView, elements.pastStudyView, elements.printReviewView, elements.emptyView].forEach(view => view.classList.add("hidden"));
    el.view.classList.remove("hidden");
    elements.backToCategories.classList.remove("hidden");
    elements.shuffleButton.disabled = true;
    el.counter.textContent = "0 / 0";
    el.meta.textContent = "";
    el.shortSection.classList.add("hidden");
    el.detailSection.classList.add("hidden");
    el.question.textContent = "読み込み中…";
    renderTimerControls();
    try {
      const text = await fetchTextFromUrls([DATA_URL], "denken2_essay_cards.tsv");
      if (loadId !== study.loadId || !study.active) return;
      study.cards = parseCards(text);
      let favoritesChanged = false;
      for (const card of study.cards) {
        for (const oldId of (card.replaces_ids || "").split("|").filter(Boolean)) {
          if (!study.favorites.delete(oldId)) continue;
          study.favorites.add(card.id);
          favoritesChanged = true;
        }
      }
      if (favoritesChanged) saveFavorites();
      study.phases.clear();
      populateBookFilters();
      populateCategories();
      rebuildQueue();
    } catch (error) {
      if (loadId !== study.loadId || !study.active) return;
      console.error("論説暗記データの読み込みに失敗しました", { url: DATA_URL, error });
      el.question.textContent = error.message;
    }
  }

  function leave() {
    ++study.loadId;
    study.active = false;
    stop();
    audioController?.leave();
    el.view.classList.add("hidden");
  }

  document.addEventListener("DOMContentLoaded", () => {
    for (const [name, id] of Object.entries({
      view: "essayView", question: "essayQuestion", shortAnswer: "essayShortAnswer",
      detailAnswer: "essayDetailAnswer", shortSection: "essayShortSection", detailSection: "essayDetailSection",
      tapArea: "essayTapArea", counter: "essayCounter", phase: "essayPhase", meta: "essayCardMeta", warning: "essayWarning",
      favorite: "essayFavorite", source: "essaySource", chapter: "essayChapter", section: "essaySection",
      bookFilters: "essayBookFilters", cardList: "essayCardList", listDetails: "essayCardListDetails",
      category: "essayCategory", order: "essayOrder", previous: "essayPrevious", next: "essayNext",
      autoSettings: "essayAutoSettings", start: "essayStart", pause: "essayPause", resume: "essayResume",
      stop: "essayStop", skip: "essaySkip", countdown: "essayCountdown"
    })) el[name] = document.getElementById(id);
    const saved = readJSON(SETTINGS_KEY, {});
    study.settings = { ...defaults, ...saved };
    study.settings.detailSeconds = clampSeconds(saved.detailSeconds ?? saved.answerSeconds ?? defaults.detailSeconds);
    study.settings.questionSeconds = clampSeconds(study.settings.questionSeconds);
    study.settings.shortSeconds = clampSeconds(study.settings.shortSeconds);
    delete study.settings.answerSeconds;
    const favoriteValues = readJSON(FAVORITES_KEY, []);
    study.favorites = new Set(Array.isArray(favoriteValues) ? favoriteValues.filter(value => typeof value === "string") : []);
    for (const [id, key] of Object.entries({
      essayQuestionLang: "questionLang", essayAnswerLang: "answerLang", essaySubject: "subject",
      essaySource: "source", essayChapter: "chapter", essaySection: "section",
      essayCategory: "category", essayOrder: "order", essayFavoriteOnly: "favoriteOnly",
      essayAnswerStyle: "answerStyle", essayQuestionSeconds: "questionSeconds",
      essayShortSeconds: "shortSeconds", essayDetailSeconds: "detailSeconds", essayRepeat: "repeat"
    })) {
      const input = document.getElementById(id);
      input.dataset.setting = key;
      if (input.type === "checkbox") input.checked = Boolean(study.settings[key]);
      else input.value = study.settings[key];
    }
    for (const input of document.querySelectorAll('input[name="essayMode"]')) {
      input.dataset.setting = "mode";
      input.checked = input.value === study.settings.mode;
    }
    const settingsPanel = el.view.querySelector(".essay-settings");
    settingsPanel.addEventListener("change", settingChanged);
    settingsPanel.addEventListener("input", event => {
      if (event.target.type === "number" && event.target.value !== "") settingChanged(event);
    });
    document.getElementById("essayModeButton").addEventListener("click", enter);
    el.tapArea.addEventListener("click", tap);
    el.tapArea.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); tap(); }
    });
    el.previous.addEventListener("click", () => moveAndRestart(-1));
    el.next.addEventListener("click", () => moveAndRestart(1));
    el.skip.addEventListener("click", () => moveAndRestart(1));
    el.start.addEventListener("click", start);
    el.pause.addEventListener("click", pause);
    el.resume.addEventListener("click", resume);
    el.stop.addEventListener("click", stop);
    el.favorite.addEventListener("click", () => {
      const card = current();
      if (!card) return;
      toggleFavorite(card.id);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pause();
      else renderTimerControls();
    });
    audioController = window.createEssayAudioController({
      queue: () => study.queue,
      scope: () => ({ subject: study.settings.subject, source: study.settings.source,
        chapter: study.settings.chapter, section: study.settings.section,
        category: study.settings.category, favoriteOnly: study.settings.favoriteOnly,
        order: study.settings.order }),
      meta: cardMeta, renderText, refreshCards,
      isFavorite: id => study.favorites.has(id), toggleFavorite
    });
    window.essayModeController = { leave };
  });
})();
