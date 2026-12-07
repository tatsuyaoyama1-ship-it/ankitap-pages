(() => {
  const pronunciations = [
    ["吸出し管", "すいだしかん"], ["壊食", "かいしょく"],
    ["進相", "しんそう"], ["遅相", "ちそう"], ["需給", "じゅきゅう"],
    ["1線地絡", "いっせんちらく"], ["一線地絡", "いっせんちらく"],
    ["AVR", "エーブイアール"], ["LFC", "エルエフシー"],
    ["AFC", "エーエフシー"], ["ELD", "イーエルディー"]
  ];

  function japaneseNumber(value) {
    const digits = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
    const number = Number(value);
    if (number === 0) return "ぜろ";
    if (number >= 10000) return value;
    let rest = number;
    let result = "";
    for (const [unit, sound] of [[1000, "せん"], [100, "ひゃく"], [10, "じゅう"]]) {
      const count = Math.floor(rest / unit);
      if (count) result += (count === 1 ? "" : digits[count]) + sound;
      rest %= unit;
    }
    return result + digits[rest];
  }

  function normalize(value, lang) {
    const text = new DOMParser().parseFromString(value || "", "text/html").body.textContent || "";
    let result = text
      .replace(/\\(?:begin|end)\{[^}]+\}/g, " ")
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 / $2")
      .replace(/\\(?:left|right|mathrm|text|mathbf)\b/g, "")
      .replace(/\\(Delta|delta|omega|theta|phi|pi|times|cdot|pm|leq|geq)\b/g, (_, name) => ({
        ja: { Delta: "デルタ", delta: "デルタ", omega: "オメガ", theta: "シータ", phi: "ファイ",
          pi: "パイ", times: "かける", cdot: "かける", pm: "プラスマイナス", leq: "以下", geq: "以上" },
        en: { Delta: "delta", delta: "delta", omega: "omega", theta: "theta", phi: "phi",
          pi: "pi", times: "times", cdot: "times", pm: "plus or minus", leq: "less than or equal to", geq: "greater than or equal to" }
      })[lang]?.[name] || name)
      .replace(/\\[()[\]]|\$\$?/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/(^|\n)\s*[-*・]\s+/g, "$1")
      .replace(/[*_#`|~{}^]/g, " ");
    if (lang === "ja") {
      result = result.replace(/\b(\d{1,4})\s*(kV|Hz)\b/gi, (_, number, unit) =>
        `${japaneseNumber(number)}${unit.toLowerCase() === "kv" ? "キロボルト" : "ヘルツ"}`);
      for (const [term, sound] of pronunciations) result = result.replaceAll(term, sound);
    } else {
      result = result.replace(/\b(\d+)\s*kV\b/gi, "$1 kilovolts")
        .replace(/\b(\d+)\s*Hz\b/gi, "$1 hertz");
    }
    return result.replace(/[ \t]*\n+[ \t]*/g, (match, offset, source) => {
      const preceding = source.slice(0, offset).trimEnd();
      return /[.!?。！？、,;；:]$/.test(preceding) ? " " : lang === "en" ? ". " : "。";
    }).replace(/\s+/g, " ").trim();
  }

  function preferredVoice(voices, lang) {
    const matching = voices.filter(voice => voice.lang.toLowerCase().startsWith(lang));
    const choices = lang === "en"
      ? [["Google US English", "en-US"], ["Eddy", "en-US"], ["Flo", "en-US"],
        ["Reed", "en-US"], ["Shelley", "en-US"],
        ["Google UK English Female", "en-GB"], ["Google UK English Male", "en-GB"],
        ["Karen", "en-AU"], ["Eddy", "en-GB"], ["Flo", "en-GB"]]
      : [["Kyoko", "ja-JP"], ["Google 日本語", "ja-JP"]];
    for (const [name, locale] of choices) {
      const voice = matching.find(item => item.name.startsWith(name) && item.lang.toLowerCase() === locale.toLowerCase());
      if (voice) return voice;
    }
    const fallback = lang === "en"
      ? matching.filter(voice => voice.name !== "Samantha" && voice.name !== "Daniel")
      : matching;
    const available = fallback.length ? fallback : matching;
    return available.find(voice => voice.localService && voice.default) ||
      available.find(voice => voice.localService) || available.find(voice => voice.default) || available[0];
  }

  function createSpeech() {
    const synth = window.speechSynthesis;
    let utterance = null;
    return {
      available: Boolean(synth && window.SpeechSynthesisUtterance),
      voices: () => synth ? synth.getVoices() : [],
      preferredVoice: lang => synth ? preferredVoice(synth.getVoices(), lang) : null,
      onVoicesChanged(callback) {
        synth?.addEventListener?.("voiceschanged", callback);
      },
      speak(text, options) {
        if (!synth || !window.SpeechSynthesisUtterance) throw new Error("このブラウザは音声合成に対応していません。");
        if (utterance) {
          utterance.onend = null;
          utterance.onerror = null;
          synth.cancel();
        }
        const next = new SpeechSynthesisUtterance(normalize(text, options.lang));
        utterance = next;
        next.rate = options.rate;
        const voice = synth.getVoices().find(item => options.voiceURI && item.voiceURI === options.voiceURI &&
          item.lang.toLowerCase().startsWith(options.lang)) || preferredVoice(synth.getVoices(), options.lang);
        if (voice) next.voice = voice;
        next.lang = voice?.lang || (options.lang === "en" ? "en-US" : "ja-JP");
        next.onend = event => {
          if (utterance !== next) return;
          utterance = null;
          options.onEnd?.(event);
        };
        next.onerror = event => {
          if (utterance !== next) return;
          utterance = null;
          options.onError?.(event);
        };
        synth.speak(next);
      },
      pause: () => synth?.pause(),
      resume: () => synth?.resume(),
      stop() {
        if (utterance) { utterance.onend = null; utterance.onerror = null; utterance = null; }
        synth?.cancel();
      }
    };
  }

  window.essaySpeechText = { normalize, pronunciations };
  window.createEssaySpeech = createSpeech;
})();
