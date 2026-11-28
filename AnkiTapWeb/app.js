const DATA_URLS = [
  assetUrl("data/cards.csv"),
  assetUrl("AnkiTap/AnkiTap/cards.csv")
];
const DENKEN_URL = assetUrl("data/denken_questions.tsv");
const FAVORITE_STORAGE_KEY = "ankitap.favoriteCardKeys.v1";
const PAST_FAVORITE_STORAGE_KEY = "ankitap.favoriteQuestionIds.v1";
const ALL_CATEGORIES = "__all_categories__";

function assetUrl(path) {
  return new URL(`../${path.replace(/^\/+/, "")}`, document.baseURI).href;
}

function imageAssetUrl(path) {
  return assetUrl(path.replace(/\.png$/i, ".webp"));
}

function setImageSource(image, path) {
  const originalUrl = assetUrl(path);
  const webpUrl = imageAssetUrl(path);
  image.onerror = () => {
    if (image.src !== originalUrl) {
      console.error("画像のWebP読み込みに失敗しました。PNGへフォールバックします。", { url: image.src, fallbackUrl: originalUrl });
      image.onerror = null;
      image.src = originalUrl;
    }
  };
  image.src = webpUrl;
}

async function fetchTextFromUrls(urls, label) {
  const errors = [];

  for (const url of urls) {
    try {
      const response = await fetch(url, { cache: "no-store" });

      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }

      return await response.text();
    } catch (error) {
      errors.push({ url, error });
      console.error(`${label} の読み込みに失敗しました。`, { url, error });
    }
  }

  const triedUrls = errors.map(item => item.url).join(", ");
  throw new Error(`${label}を読み込めませんでした。確認したURL: ${triedUrls}`);
}

const fillBlankSteps = [
  { key: "blank_answers_list", label: "解答" },
  { key: "supplement_only", label: "補足" }
];

const essaySteps = [
  { key: "final_answer", label: "模範解答" },
  { key: "study_tips", label: "補足" }
];

const subQuestionSections = [
  { key: "formulas", label: "使用公式" },
  { key: "calculation", label: "計算過程" },
  { key: "answer", label: "解答" }
];

const subjectLabels = {
  riron: "理論",
  denryoku: "電力",
  kikai: "機械",
  houki: "法規",
  denryoku_kanri: "電力・管理",
  kikai_seigyo: "機械・制御"
};

const pastGenreLabels = {
  essay: "論説",
  dc: "直流機",
  synchronous: "同期機",
  induction: "誘導機",
  transformer: "変圧器",
  power_electronics: "パワーエレクトロニクス",
  control: "自動制御",
  generation: "発電設備",
  short_circuit: "短絡故障",
  ground_fault: "地絡故障",
  vector: "送配電線路のベクトル計算",
  distribution: "配電・電圧",
  lines: "送電線・ケーブル",
  substation: "変電設備",
  protection: "保護・絶縁",
  grounding: "接地方式",
  stability: "系統安定度",
  supply: "需給・周波数",
  renewables: "再生可能エネルギー"
};

const pastGenreOrder = {
  kikai_seigyo: ["dc", "synchronous", "induction", "transformer", "power_electronics", "control"],
  denryoku_kanri: ["essay", "generation", "short_circuit", "ground_fault", "vector", "distribution", "lines", "substation", "protection", "grounding", "stability", "supply", "renewables"]
};

// Each year's array follows question numbers 1 through 4 or 6.
const pastGenresByYear = {
  kikai_seigyo: {
    r07: ["synchronous", "induction", "power_electronics", "control"],
    r06: ["synchronous", "transformer", "power_electronics", "control"],
    r05: ["synchronous", "transformer", "power_electronics", "control"],
    r04: ["synchronous", "induction", "power_electronics", "control"],
    r03: ["induction", "transformer", "power_electronics", "control"],
    r02: ["induction", "transformer", "power_electronics", "control"],
    r01: ["induction", "transformer", "power_electronics", "control"],
    h30: ["induction", "synchronous", "power_electronics", "control"],
    h29: ["synchronous", "transformer", "power_electronics", "control"],
    h28: ["induction", "transformer", "power_electronics", "control"],
    h27: ["synchronous", "transformer", "power_electronics", "control"],
    h26: ["induction", "synchronous", "power_electronics", "control"],
    h25: ["induction", "transformer", "power_electronics", "control"],
    h24: ["dc", "synchronous", "power_electronics", "control"]
  },
  denryoku_kanri: {
    r07: ["generation", "ground_fault", "short_circuit", "vector", "protection", "supply"],
    r06: ["generation", "protection", "ground_fault", "vector", "substation", "renewables"],
    r05: ["generation", "lines", "stability", "distribution", "grounding", "supply"],
    r04: ["generation", "protection", "vector", "protection", "renewables", "distribution"],
    r03: ["generation", "protection", "short_circuit", "renewables", "lines", "supply"],
    r02: ["generation", "protection", "ground_fault", "distribution", "lines", "substation"],
    r01: ["generation", "vector", "stability", "distribution", "distribution", "renewables"],
    h30: ["generation", "substation", "vector", "lines", "substation", "grounding"],
    h29: ["generation", "stability", "substation", "vector", "distribution", "substation"],
    h28: ["generation", "substation", "lines", "ground_fault", "grounding", "short_circuit"],
    h27: ["generation", "substation", "distribution", "vector", "distribution", "lines"],
    h26: ["generation", "substation", "lines", "vector", "renewables", "substation"],
    h25: ["generation", "lines", "protection", "vector", "substation", "supply"],
    h24: ["generation", "lines", "lines", "short_circuit", "substation", "substation"]
  }
};

const stageLabels = {
  first: "一次試験",
  second: "二次試験"
};

const state = {
  mode: null,
  allCards: [],
  cards: [],
  currentIndex: 0,
  showingAnswer: false,
  selectedCategory: null,
  formulaView: "card",
  cardListSearchText: "",
  cardListScrollTop: 0,
  favoriteOnly: false,
  favoriteCardKeys: loadFavoriteCardKeys(),
  pastFavoriteOnly: false,
  favoriteQuestionIds: loadFavoriteQuestionIds(),
  explanationTransitionInProgress: false,
  pastQuestions: [],
  visiblePastQuestions: [],
  pastIndex: 0,
  pastStep: 0,
  pastTabsRevealed: false,
  revealedBlankCount: 0,
  blankRevealInProgress: false,
  selectedPastFilter: null,
  pastBrowseMode: null,
  pastBrowseSubject: null
};

let cardListSearchTimer = null;

const elements = {
  backToCategories: document.querySelector("#backToCategories"),
  shuffleButton: document.querySelector("#shuffleButton"),
  modeView: document.querySelector("#modeView"),
  formulaModeButton: document.querySelector("#formulaModeButton"),
  pastQuestionModeButton: document.querySelector("#pastQuestionModeButton"),
  printReviewModeButton: document.querySelector("#printReviewModeButton"),
  formulaViewTools: document.querySelector("#formulaViewTools"),
  formulaCardViewButton: document.querySelector("#formulaCardViewButton"),
  formulaListViewButton: document.querySelector("#formulaListViewButton"),
  formulaCategorySelect: document.querySelector("#formulaCategorySelect"),
  categoryView: document.querySelector("#categoryView"),
  categoryList: document.querySelector("#categoryList"),
  favoriteOnlyToggle: document.querySelector("#favoriteOnlyToggle"),
  favoriteOnlyCount: document.querySelector("#favoriteOnlyCount"),
  cardListView: document.querySelector("#cardListView"),
  cardListSearch: document.querySelector("#cardListSearch"),
  cardListFavoriteOnlyToggle: document.querySelector("#cardListFavoriteOnlyToggle"),
  cardListCondition: document.querySelector("#cardListCondition"),
  cardListCount: document.querySelector("#cardListCount"),
  cardListEmpty: document.querySelector("#cardListEmpty"),
  cardList: document.querySelector("#cardList"),
  pastBrowseView: document.querySelector("#pastBrowseView"),
  pastTheoryButton: document.querySelector("#pastTheoryButton"),
  pastFirstPowerButton: document.querySelector("#pastFirstPowerButton"),
  pastFirstMachineButton: document.querySelector("#pastFirstMachineButton"),
  pastLawButton: document.querySelector("#pastLawButton"),
  pastTheoryCount: document.querySelector("#pastTheoryCount"),
  pastFirstPowerCount: document.querySelector("#pastFirstPowerCount"),
  pastFirstMachineCount: document.querySelector("#pastFirstMachineCount"),
  pastLawCount: document.querySelector("#pastLawCount"),
  pastPowerButton: document.querySelector("#pastPowerButton"),
  pastMachineButton: document.querySelector("#pastMachineButton"),
  pastYearButton: document.querySelector("#pastYearButton"),
  pastPowerCount: document.querySelector("#pastPowerCount"),
  pastMachineCount: document.querySelector("#pastMachineCount"),
  pastYearCount: document.querySelector("#pastYearCount"),
  pastFilterView: document.querySelector("#pastFilterView"),
  pastFilterHeading: document.querySelector("#pastFilterHeading"),
  pastFilterList: document.querySelector("#pastFilterList"),
  pastFilterEmpty: document.querySelector("#pastFilterEmpty"),
  pastFavoriteOnlyToggle: document.querySelector("#pastFavoriteOnlyToggle"),
  pastFavoriteOnlyCount: document.querySelector("#pastFavoriteOnlyCount"),
  studyView: document.querySelector("#studyView"),
  pastStudyView: document.querySelector("#pastStudyView"),
  printReviewView: document.querySelector("#printReviewView"),
  printYearFilter: document.querySelector("#printYearFilter"),
  printSubjectFilter: document.querySelector("#printSubjectFilter"),
  printReviewStatusFilter: document.querySelector("#printReviewStatusFilter"),
  printReviewCount: document.querySelector("#printReviewCount"),
  printButton: document.querySelector("#printButton"),
  printReviewPages: document.querySelector("#printReviewPages"),
  emptyView: document.querySelector("#emptyView"),
  emptyTitle: document.querySelector("#emptyTitle"),
  emptyMessage: document.querySelector("#emptyMessage"),
  favoriteEmptyActions: document.querySelector("#favoriteEmptyActions"),
  disableFavoriteOnlyButton: document.querySelector("#disableFavoriteOnlyButton"),
  emptyBackToCategoriesButton: document.querySelector("#emptyBackToCategoriesButton"),
  cardCounter: document.querySelector("#cardCounter"),
  cardState: document.querySelector("#cardState"),
  progressBar: document.querySelector("#progressBar"),
  debugMeta: document.querySelector("#debugMeta"),
  favoriteButton: document.querySelector("#favoriteButton"),
  favoriteStar: document.querySelector("#favoriteStar"),
  favoriteButtonText: document.querySelector("#favoriteButtonText"),
  cardButton: document.querySelector("#cardButton"),
  cardCategory: document.querySelector("#cardCategory"),
  modeLabel: document.querySelector("#modeLabel"),
  cardContent: document.querySelector("#cardContent"),
  tapHint: document.querySelector("#tapHint"),
  explanationButton: document.querySelector("#explanationButton"),
  previousButton: document.querySelector("#previousButton"),
  nextButton: document.querySelector("#nextButton"),
  pastCounter: document.querySelector("#pastCounter"),
  pastSubject: document.querySelector("#pastSubject"),
  pastFavoriteButton: document.querySelector("#pastFavoriteButton"),
  pastFavoriteStar: document.querySelector("#pastFavoriteStar"),
  pastDebugMeta: document.querySelector("#pastDebugMeta"),
  pastReviewStatus: document.querySelector("#pastReviewStatus"),
  pastQuestionPanel: document.querySelector(".past-question-panel"),
  pastQuestionTextLabel: document.querySelector("#pastQuestionTextLabel"),
  pastQuestionText: document.querySelector("#pastQuestionText"),
  pastQuestionImageLabel: document.querySelector("#pastQuestionImageLabel"),
  pastQuestionImage: document.querySelector("#pastQuestionImage"),
  pastTabs: document.querySelector("#pastTabs"),
  pastAnswerContent: document.querySelector("#pastAnswerContent"),
  pastPreviousButton: document.querySelector("#pastPreviousButton"),
  pastNextButton: document.querySelector("#pastNextButton"),
  explanationDialog: document.querySelector("#explanationDialog"),
  explanationContent: document.querySelector("#explanationContent"),
  closeExplanation: document.querySelector("#closeExplanation"),
  closeExplanationFooter: document.querySelector("#closeExplanationFooter"),
  nextFromExplanation: document.querySelector("#nextFromExplanation")
};

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  loadCards();
});

function bindEvents() {
  elements.formulaModeButton.addEventListener("click", enterFormulaMode);
  elements.pastQuestionModeButton.addEventListener("click", enterPastQuestionMode);
  elements.pastTheoryButton.addEventListener("click", () => selectPastBrowse("firstSubject", "riron"));
  elements.pastFirstPowerButton.addEventListener("click", () => selectPastBrowse("firstSubject", "denryoku"));
  elements.pastFirstMachineButton.addEventListener("click", () => selectPastBrowse("firstSubject", "kikai"));
  elements.pastLawButton.addEventListener("click", () => selectPastBrowse("firstSubject", "houki"));
  elements.pastPowerButton.addEventListener("click", () => selectPastBrowse("genre", "denryoku_kanri"));
  elements.pastMachineButton.addEventListener("click", () => selectPastBrowse("genre", "kikai_seigyo"));
  elements.pastYearButton.addEventListener("click", () => selectPastBrowse("year", null));
  elements.printReviewModeButton.addEventListener("click", enterPrintReviewMode);
  elements.backToCategories.addEventListener("click", handleBack);
  elements.shuffleButton.addEventListener("click", shuffleCards);
  elements.formulaCardViewButton.addEventListener("click", showFormulaCardView);
  elements.formulaListViewButton.addEventListener("click", showFormulaListView);
  elements.formulaCategorySelect.addEventListener("change", handleFormulaCategoryChange);
  elements.favoriteOnlyToggle.addEventListener("change", handleFavoriteOnlyChange);
  elements.cardListFavoriteOnlyToggle.addEventListener("change", handleCardListFavoriteOnlyChange);
  elements.pastFavoriteOnlyToggle.addEventListener("change", handlePastFavoriteOnlyChange);
  elements.pastFavoriteButton.addEventListener("click", handlePastFavoriteButtonClick);
  elements.cardListSearch.addEventListener("input", handleCardListSearchInput);
  elements.favoriteButton.addEventListener("pointerdown", event => event.stopPropagation());
  elements.favoriteButton.addEventListener("click", handleFavoriteButtonClick);
  elements.disableFavoriteOnlyButton.addEventListener("click", disableFavoriteOnlyFromEmpty);
  elements.emptyBackToCategoriesButton.addEventListener("click", showCategories);
  elements.cardButton.addEventListener("click", handleCardTap);
  elements.previousButton.addEventListener("click", () => handleMove(-1));
  elements.nextButton.addEventListener("click", goToNextCard);
  elements.pastPreviousButton.addEventListener("click", () => movePastQuestion(-1));
  elements.pastNextButton.addEventListener("click", () => movePastQuestion(1));
  elements.pastQuestionPanel.addEventListener("click", handlePastQuestionTap);
  elements.pastAnswerContent.addEventListener("click", handlePastAnswerTap);
  elements.explanationButton.addEventListener("click", showExplanation);
  elements.closeExplanation.addEventListener("click", closeExplanationDialog);
  elements.closeExplanationFooter.addEventListener("click", closeExplanationDialog);
  elements.nextFromExplanation.addEventListener("click", handleNextFromExplanation);
  [elements.printYearFilter, elements.printSubjectFilter, elements.printReviewStatusFilter].forEach(select => {
    select.addEventListener("change", renderPrintReviewPages);
  });
  elements.printButton.addEventListener("click", printReviewPages);
  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => fitMathToAvailableWidth([
      elements.pastQuestionText,
      elements.pastAnswerContent,
      elements.explanationContent
    ]));
  });
}

async function loadCards() {
  try {
    const text = await fetchTextFromUrls(DATA_URLS, "cards.csv");
    state.allCards = parseDelimitedCards(text).map((card, index) => ({
      ...card,
      listNumber: index + 1
    }));

    if (state.allCards.length === 0) {
      showEmpty("cards.csvにquestionとanswerの列を追加してください。");
      return;
    }

    showModeSelection();
  } catch (error) {
    showEmpty(`${error.message} ローカルサーバーから開いているか確認してください。`);
  }
}

async function loadPastQuestions() {
  if (state.pastQuestions.length > 0) {
    return;
  }

  const text = await fetchTextFromUrls([DENKEN_URL], "denken_questions.tsv");
  state.pastQuestions = parsePastQuestions(text).filter(question =>
    question.stage === "second" || (question.stage === "first" && question.year === "r07")
  );

  if (state.pastQuestions.length === 0) {
    throw new Error("denken_questions.tsvに表示できる問題がありません。");
  }
}

function parseDelimitedCards(text) {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const candidates = [",", "\t", ";"].map(delimiter => parseDelimited(normalized, delimiter));
  const rows = candidates.find(hasKnownHeader) ?? candidates.sort((a, b) => maxColumns(b) - maxColumns(a))[0] ?? [];

  if (rows.length === 0) {
    return [];
  }

  const header = rows[0].map(normalizeHeader);
  const column = name => header.indexOf(name);
  const questionIndex = column("question");
  const answerIndex = column("answer");
  const categoryIndex = column("category");
  const explanationIndex = column("explanation");
  const formulaIdIndex = column("formula_id");

  if (questionIndex < 0 || answerIndex < 0) {
    return [];
  }

  return rows.slice(1).flatMap(row => {
    const question = (row[questionIndex] ?? "").trim();
    const answer = (row[answerIndex] ?? "").trim();

    if (!question || !answer) {
      return [];
    }

    return {
      question,
      answer,
      formulaId: (row[formulaIdIndex] ?? "").trim() || null,
      category: (row[categoryIndex] ?? "").trim() || null,
      explanation: (row[explanationIndex] ?? "").trim() || null
    };
  });
}

function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (character === '"') {
      if (inQuotes && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (character === delimiter && !inQuotes) {
      row.push(field);
      field = "";
    } else if (character === "\n" && !inQuotes) {
      row.push(field);
      if (row.some(value => value.trim())) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (field || row.length > 0) {
    row.push(field);
    if (row.some(value => value.trim())) {
      rows.push(row);
    }
  }

  return rows;
}

function normalizeHeader(value) {
  return value.replace(/^\uFEFF/, "").trim().toLowerCase();
}

function hasKnownHeader(rows) {
  if (rows.length === 0) {
    return false;
  }

  const header = rows[0].map(normalizeHeader);
  return header.includes("question") && header.includes("answer");
}

function maxColumns(rows) {
  return rows.reduce((count, row) => Math.max(count, row.length), 0);
}

function parsePastQuestions(text) {
  const rows = parseDelimited(text.replace(/\r\n/g, "\n").replace(/\r/g, "\n"), "\t");

  if (rows.length === 0) {
    return [];
  }

  const header = rows[0].map(normalizeHeader);
  const column = name => header.indexOf(name);
  const value = (row, name) => {
    const index = column(name);
    return index < 0 ? "" : (row[index] ?? "").trim();
  };
  const required = ["id", "year", "stage", "subject", "question_no"];

  if (required.some(name => column(name) < 0)) {
    return [];
  }

  return rows.slice(1).flatMap(row => {
    const questionImage = value(row, "question_image");
    const questionText = value(row, "question_text");

    if (!questionImage && !questionText) {
      return [];
    }

    return {
      id: value(row, "id"),
      year: value(row, "year"),
      stage: value(row, "stage"),
      subject: value(row, "subject"),
      genre: value(row, "genre"),
      questionNo: value(row, "question_no"),
      questionType: value(row, "question_type") || "calculation",
      reviewStatus: value(row, "review_status") || "draft",
      questionText,
      questionImage,
      annotation: value(row, "annotation"),
      answerImages: imageList(value(row, "answer_images") || value(row, "answer_image")),
      blankAnswersText: value(row, "blank_answers"),
      blankAnswers: parseBlankAnswers(value(row, "blank_answers")),
      answer_policy: value(row, "answer_policy"),
      formulas: value(row, "formulas"),
      calculation_tips: value(row, "calculation_tips"),
      study_tips: value(row, "study_tips"),
      explanation: value(row, "explanation"),
      final_answer: value(row, "final_answer"),
      subQuestions: parseSubQuestions(row, value),
      essay_outline: value(row, "essay_outline") || value(row, "answer_outline") || value(row, "answer_policy"),
      keywords: value(row, "keywords") || value(row, "important_keywords") || value(row, "formulas"),
      answer_outline: value(row, "answer_outline") || value(row, "answer_policy"),
      important_keywords: value(row, "important_keywords") || value(row, "keywords") || value(row, "formulas"),
      model_answer: value(row, "model_answer") || value(row, "final_answer"),
      supplement: value(row, "supplement") || value(row, "supplemental") || value(row, "explanation") || value(row, "calculation_tips"),
      source: value(row, "source"),
      tags: value(row, "tags"),
      official_answer_ref: value(row, "official_answer_ref"),
      formula_ids: value(row, "formula_ids")
    };
  });
}

function imageList(text) {
  return text
    .split("|")
    .map(item => item.trim())
    .filter(Boolean);
}

function parseSubQuestions(row, value) {
  const suffixes = ["", "a", "b", "c", "d", "e"];

  return [1, 2, 3, 4, 5, 6, 7, 8].flatMap(number => suffixes.flatMap(suffix => {
    const prefix = `sub${number}${suffix}`;
    const subQuestion = {
      label: value(row, `${prefix}_label`) || (suffix ? `(${number})(${suffix})` : `小問${number}`),
      policy: value(row, `${prefix}_policy`),
      formulas: value(row, `${prefix}_formulas`),
      calculation: value(row, `${prefix}_calculation`),
      tips: value(row, `${prefix}_tips`),
      answer: value(row, `${prefix}_answer`),
      answerImages: imageList(value(row, `${prefix}_answer_images`) || value(row, `${prefix}_answer_image`))
    };
    const hasContent = Object.entries(subQuestion).some(([key, item]) => {
      if (key === "label") {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      return Boolean(item);
    });
    return hasContent ? [subQuestion] : [];
  }));
}

function parseBlankAnswers(text) {
  return text.split("|").reduce((answers, pair) => {
    const separatorIndex = pair.indexOf("=");

    if (separatorIndex <= 0) {
      return answers;
    }

    const key = pair.slice(0, separatorIndex).trim();
    const value = pair.slice(separatorIndex + 1).trim();

    if (key && value) {
      answers[key] = value;
    }

    return answers;
  }, {});
}

function hideFormulaListInterface() {
  elements.formulaViewTools.classList.add("hidden");
  elements.cardListView.classList.add("hidden");
}

function showModeSelection() {
  window.essayModeController?.leave();
  state.mode = null;
  state.selectedCategory = null;
  state.cards = [];
  state.currentIndex = 0;
  state.showingAnswer = false;
  state.formulaView = "card";
  state.cardListSearchText = "";
  state.cardListScrollTop = 0;
  state.favoriteOnly = false;
  state.pastIndex = 0;
  state.pastStep = 0;
  state.pastTabsRevealed = false;
  resetProgressiveBlankState();
  state.visiblePastQuestions = [];
  state.selectedPastFilter = null;
  state.pastBrowseMode = null;
  state.pastBrowseSubject = null;
  state.pastFavoriteOnly = false;
  clearTimeout(cardListSearchTimer);
  elements.favoriteOnlyToggle.checked = false;
  elements.cardListFavoriteOnlyToggle.checked = false;
  elements.pastFavoriteOnlyToggle.checked = false;
  elements.cardListSearch.value = "";

  hideFormulaListInterface();
  elements.modeView.classList.remove("hidden");
  elements.categoryView.classList.add("hidden");
  elements.pastBrowseView.classList.add("hidden");
  elements.pastFilterView.classList.add("hidden");
  elements.studyView.classList.add("hidden");
  elements.pastStudyView.classList.add("hidden");
  elements.printReviewView.classList.add("hidden");
  document.querySelector("#essayView").classList.add("hidden");
  elements.emptyView.classList.add("hidden");
  elements.backToCategories.classList.add("hidden");
  elements.shuffleButton.disabled = true;
  hideDebugMeta();
}

function enterFormulaMode() {
  state.mode = "formula";
  renderCategories();
}

async function enterPastQuestionMode() {
  try {
    state.mode = "past";
    await loadPastQuestions();
    renderPastBrowse();
  } catch (error) {
    showEmpty(`${error.message} ローカルサーバーから開いているか確認してください。`);
  }
}

function genreForQuestion(question) {
  if (question.subject === "denryoku_kanri" && ["essay", "fill_blank"].includes(question.questionType)) {
    return pastGenreLabels.essay;
  }
  const explicit = question.genre?.trim();
  if (explicit) {
    return pastGenreLabels[explicit] ?? explicit;
  }
  const key = pastGenresByYear[question.subject]?.[question.year]?.[Number(question.questionNo) - 1];
  return pastGenreLabels[key] ?? "未分類";
}

function renderPastBrowse() {
  state.pastBrowseMode = null;
  state.pastBrowseSubject = null;
  state.selectedPastFilter = null;
  state.visiblePastQuestions = [];
  const count = subject => state.pastQuestions.filter(question => question.subject === subject).length;
  elements.pastTheoryCount.textContent = `${count("riron")}問`;
  elements.pastFirstPowerCount.textContent = `${count("denryoku")}問`;
  elements.pastFirstMachineCount.textContent = `${count("kikai")}問`;
  elements.pastLawCount.textContent = `${count("houki")}問`;
  elements.pastPowerCount.textContent = `${count("denryoku_kanri")}問`;
  elements.pastMachineCount.textContent = `${count("kikai_seigyo")}問`;
  elements.pastYearCount.textContent = `${state.pastQuestions.length}問`;

  hideFormulaListInterface();
  elements.modeView.classList.add("hidden");
  elements.categoryView.classList.add("hidden");
  elements.pastFilterView.classList.add("hidden");
  elements.studyView.classList.add("hidden");
  elements.pastStudyView.classList.add("hidden");
  elements.printReviewView.classList.add("hidden");
  elements.emptyView.classList.add("hidden");
  elements.pastBrowseView.classList.remove("hidden");
  elements.backToCategories.classList.remove("hidden");
  elements.shuffleButton.disabled = true;
  hideDebugMeta();
}

function selectPastBrowse(mode, subject) {
  state.pastBrowseMode = mode;
  state.pastBrowseSubject = subject;
  state.selectedPastFilter = null;
  state.visiblePastQuestions = [];
  renderPastFilters();
}

async function enterPrintReviewMode() {
  try {
    state.mode = "print";
    await loadPastQuestions();
    renderPrintReviewFilters();
    renderPrintReviewPages();
  } catch (error) {
    showEmpty(`${error.message} ローカルサーバーから開いているか確認してください。`);
  }
}

function renderPastFilters() {
  const byGenre = state.pastBrowseMode === "genre";
  const byFirstSubject = state.pastBrowseMode === "firstSubject";
  const filters = byGenre
    ? pastGenreFilters(state.pastBrowseSubject)
    : pastQuestionFilters().filter(filter => !byFirstSubject || (
      filter.stage === "first" && filter.subject === state.pastBrowseSubject
    ));
  const filtersByStage = new Map();
  const favoriteCount = state.pastQuestions.filter(question =>
    ((!byGenre && !byFirstSubject) || question.subject === state.pastBrowseSubject)
      && isFavoritePastQuestion(question)
  ).length;

  elements.pastFilterHeading.textContent = byGenre || byFirstSubject
    ? subjectLabels[state.pastBrowseSubject] ?? state.pastBrowseSubject
    : "年度別";
  elements.pastFavoriteOnlyToggle.checked = state.pastFavoriteOnly;
  elements.pastFavoriteOnlyCount.textContent = `（${favoriteCount}）`;
  elements.pastFilterEmpty.classList.toggle("hidden", filters.some(filter => filter.count > 0));

  if (byGenre) {
    elements.pastFilterList.replaceChildren(...filters.map(filter => pastFilterButton(
      filter, filter.genre
    )));
  } else {
    filters.forEach(filter => {
      const stageFilters = filtersByStage.get(filter.stage) ?? [];
      stageFilters.push(filter);
      filtersByStage.set(filter.stage, stageFilters);
    });

    const sections = [...filtersByStage.entries()].map(([stage, stageFilters]) => {
      const section = document.createElement("section");
      section.className = "past-stage-section";

      const heading = document.createElement("h3");
      heading.className = "past-stage-heading";
      heading.textContent = stageLabels[stage] ?? stage;

      const list = document.createElement("div");
      list.className = "past-stage-list";
      list.replaceChildren(...stageFilters.map(filter => pastFilterButton(
        filter, byFirstSubject
          ? formatYear(filter.year)
          : `${formatYear(filter.year)} ${subjectLabels[filter.subject] ?? filter.subject}`
      )));

      section.append(heading, list);
      return section;
    });

    elements.pastFilterList.replaceChildren(...sections);
  }

  hideFormulaListInterface();
  elements.modeView.classList.add("hidden");
  elements.categoryView.classList.add("hidden");
  elements.pastBrowseView.classList.add("hidden");
  elements.studyView.classList.add("hidden");
  elements.pastStudyView.classList.add("hidden");
  elements.printReviewView.classList.add("hidden");
  elements.emptyView.classList.add("hidden");
  elements.pastFilterView.classList.remove("hidden");
  elements.backToCategories.classList.remove("hidden");
  elements.shuffleButton.disabled = true;
  hideDebugMeta();
}

function pastFilterButton(filter, label) {
  const button = document.createElement("button");
  button.className = "category-card";
  button.type = "button";
  button.innerHTML = `<strong></strong><span></span><span aria-hidden="true">›</span>`;
  button.querySelector("strong").textContent = label;
  button.querySelector("span").textContent = `${filter.count}問`;
  button.disabled = filter.count === 0;
  button.addEventListener("click", () => selectPastFilter(filter));
  return button;
}

function pastGenreFilters(subject) {
  const counts = new Map();
  eligiblePastQuestions().filter(question => question.subject === subject).forEach(question => {
    const genre = genreForQuestion(question);
    counts.set(genre, (counts.get(genre) ?? 0) + 1);
  });
  const ordered = pastGenreOrder[subject].map(key => pastGenreLabels[key]);
  const extra = [...counts.keys()].filter(genre => !ordered.includes(genre)).sort((a, b) => a.localeCompare(b, "ja"));
  return [...ordered, ...extra].map(genre => ({ subject, genre, count: counts.get(genre) ?? 0 }));
}

function pastQuestionFilters() {
  const sortYear = year => {
    if (/^r\d+$/.test(year)) {
      return 300 + Number(year.slice(1));
    }
    if (/^h\d+$/.test(year)) {
      return 200 + Number(year.slice(1));
    }
    return 0;
  };
  const grouped = new Map();

  eligiblePastQuestions().forEach(question => {
    const key = `${question.stage}\t${question.year}\t${question.subject}`;
    const current = grouped.get(key) ?? {
      stage: question.stage,
      year: question.year,
      subject: question.subject,
      count: 0
    };
    current.count += 1;
    grouped.set(key, current);
  });

  return [...grouped.values()].sort((a, b) => {
    const yearDiff = sortYear(b.year) - sortYear(a.year);
    if (yearDiff !== 0) {
      return yearDiff;
    }
    return (subjectLabels[a.subject] ?? a.subject).localeCompare(subjectLabels[b.subject] ?? b.subject, "ja");
  });
}

function formatYear(year) {
  if (/^r\d+$/.test(year)) {
    return `令和${Number(year.slice(1))}年`;
  }

  if (/^h\d+$/.test(year)) {
    return `平成${Number(year.slice(1))}年`;
  }

  return year;
}

function selectPastFilter(filter) {
  state.selectedPastFilter = filter;
  state.visiblePastQuestions = pastQuestionsForFilter(filter);
  state.pastIndex = 0;
  state.pastStep = 0;
  state.pastTabsRevealed = false;
  resetProgressiveBlankState();

  hideFormulaListInterface();
  elements.modeView.classList.add("hidden");
  elements.categoryView.classList.add("hidden");
  elements.pastBrowseView.classList.add("hidden");
  elements.pastFilterView.classList.add("hidden");
  elements.emptyView.classList.add("hidden");
  elements.studyView.classList.add("hidden");
  elements.printReviewView.classList.add("hidden");
  elements.pastStudyView.classList.remove("hidden");
  elements.backToCategories.classList.remove("hidden");

  renderPastQuestion();
}

function eligiblePastQuestions() {
  return state.pastQuestions.filter(question => !state.pastFavoriteOnly || isFavoritePastQuestion(question));
}

function pastQuestionsForFilter(filter) {
  return eligiblePastQuestions().filter(question => (
    filter.genre
      ? question.subject === filter.subject && genreForQuestion(question) === filter.genre
      : question.stage === filter.stage
      && question.year === filter.year
      && question.subject === filter.subject
  ));
}

function handlePastFavoriteOnlyChange(event) {
  state.pastFavoriteOnly = event.target.checked;
  renderPastFilters();
}

function formulaCategories() {
  const namedCategories = [...new Set(state.allCards.map(card => card.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "ja"));
  return [ALL_CATEGORIES, ...namedCategories];
}

function formulaCategoryLabel(category) {
  return category === ALL_CATEGORIES ? "すべて" : (category || "カテゴリを選択");
}

function populateFormulaCategorySelect() {
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "カテゴリを選択";

  const options = formulaCategories().map(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = formulaCategoryLabel(category);
    return option;
  });

  elements.formulaCategorySelect.replaceChildren(placeholder, ...options);
  elements.formulaCategorySelect.value = state.selectedCategory || "";
}

function updateFormulaViewControls() {
  const showingList = state.formulaView === "list";
  elements.formulaCardViewButton.setAttribute("aria-pressed", String(!showingList));
  elements.formulaListViewButton.setAttribute("aria-pressed", String(showingList));
  elements.formulaCategorySelect.value = state.selectedCategory || "";
}

function renderCategories() {
  const categories = formulaCategories();

  updateFavoriteOnlyControls();
  populateFormulaCategorySelect();
  updateFormulaViewControls();

  elements.categoryList.replaceChildren(...categories.map(category => {
    const button = document.createElement("button");
    button.className = "category-card";
    button.type = "button";
    button.innerHTML = `<strong></strong><span></span><span aria-hidden="true">›</span>`;
    button.querySelector("strong").textContent = formulaCategoryLabel(category);
    button.querySelector("span").textContent = `${countEligibleCards(category)}枚`;
    button.addEventListener("click", () => selectCategory(category));
    return button;
  }));

  elements.formulaViewTools.classList.remove("hidden");
  elements.cardListView.classList.add("hidden");
  elements.emptyView.classList.add("hidden");
  elements.modeView.classList.add("hidden");
  elements.studyView.classList.add("hidden");
  elements.pastStudyView.classList.add("hidden");
  elements.printReviewView.classList.add("hidden");
  elements.pastBrowseView.classList.add("hidden");
  elements.pastFilterView.classList.add("hidden");
  elements.categoryView.classList.remove("hidden");
  elements.backToCategories.classList.remove("hidden");
  elements.shuffleButton.disabled = true;
  hideDebugMeta();
}

function selectCategory(category, cardKey = null) {
  state.formulaView = "card";
  state.selectedCategory = category;
  state.cards = getEligibleCards(category);
  const requestedIndex = cardKey
    ? state.cards.findIndex(card => favoriteCardKey(card) === cardKey)
    : -1;
  state.currentIndex = requestedIndex >= 0 ? requestedIndex : 0;
  state.showingAnswer = false;

  if (state.cards.length === 0 && state.favoriteOnly) {
    showFavoriteEmpty();
    return;
  }

  populateFormulaCategorySelect();
  updateFormulaViewControls();
  elements.formulaViewTools.classList.remove("hidden");
  elements.cardListView.classList.add("hidden");
  elements.categoryView.classList.add("hidden");
  elements.pastBrowseView.classList.add("hidden");
  elements.pastFilterView.classList.add("hidden");
  elements.emptyView.classList.add("hidden");
  elements.pastStudyView.classList.add("hidden");
  elements.printReviewView.classList.add("hidden");
  elements.studyView.classList.remove("hidden");
  elements.backToCategories.classList.remove("hidden");

  renderCard();
}

function showFormulaCardView() {
  if (state.mode !== "formula") {
    return;
  }

  if (!state.selectedCategory) {
    state.formulaView = "card";
    renderCategories();
    return;
  }

  const currentCard = state.cards[state.currentIndex];
  selectCategory(state.selectedCategory, currentCard ? favoriteCardKey(currentCard) : null);
}

function showFormulaListView() {
  if (state.mode !== "formula") {
    return;
  }

  state.formulaView = "list";
  state.selectedCategory ||= ALL_CATEGORIES;
  populateFormulaCategorySelect();
  updateFormulaViewControls();
  updateFavoriteOnlyControls();
  elements.cardListSearch.value = state.cardListSearchText;

  elements.formulaViewTools.classList.remove("hidden");
  elements.modeView.classList.add("hidden");
  elements.categoryView.classList.add("hidden");
  elements.pastBrowseView.classList.add("hidden");
  elements.pastFilterView.classList.add("hidden");
  elements.studyView.classList.add("hidden");
  elements.pastStudyView.classList.add("hidden");
  elements.printReviewView.classList.add("hidden");
  elements.emptyView.classList.add("hidden");
  elements.cardListView.classList.remove("hidden");
  elements.backToCategories.classList.remove("hidden");
  elements.shuffleButton.disabled = true;
  hideDebugMeta();
  renderCardList();

  requestAnimationFrame(() => window.scrollTo({ top: state.cardListScrollTop, behavior: "auto" }));
}

function handleFormulaCategoryChange(event) {
  const category = event.target.value;
  state.cardListScrollTop = 0;

  if (!category) {
    showCategories();
    return;
  }

  state.selectedCategory = category;

  if (state.formulaView === "list") {
    showFormulaListView();
  } else {
    selectCategory(category);
  }
}

function handleCardListFavoriteOnlyChange(event) {
  state.favoriteOnly = event.target.checked;
  state.cardListScrollTop = 0;
  updateFavoriteOnlyControls();
  renderCardList();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function handleCardListSearchInput(event) {
  state.cardListSearchText = event.target.value;
  state.cardListScrollTop = 0;
  clearTimeout(cardListSearchTimer);
  cardListSearchTimer = setTimeout(() => {
    renderCardList();
    window.scrollTo({ top: 0, behavior: "auto" });
  }, 180);
}

function normalizedCardListText(value) {
  return String(value ?? "").normalize("NFKC").toLocaleLowerCase("ja");
}

function cardListTextContent(value) {
  const text = String(value ?? "");

  if (!/<\/?[a-z][^>]*>/i.test(text)) {
    return text;
  }

  return new DOMParser().parseFromString(text, "text/html").body.textContent || "";
}

function cardListExcerpt(value) {
  return cardListTextContent(value).replace(/\s+/g, " ").trim();
}

function getFilteredCardList() {
  const category = state.selectedCategory || ALL_CATEGORIES;
  const searchText = normalizedCardListText(state.cardListSearchText.trim());

  return state.allCards.filter(card => {
    if (!matchesCategory(card, category) || (state.favoriteOnly && !isFavoriteCard(card))) {
      return false;
    }

    if (!searchText) {
      return true;
    }

    const searchableText = normalizedCardListText([
      cardListTextContent(card.question),
      cardListTextContent(card.answer),
      cardListTextContent(card.explanation),
      card.category || ""
    ].join("\n"));
    return searchableText.includes(searchText);
  });
}

function renderCardList() {
  const cards = getFilteredCardList();
  const condition = [formulaCategoryLabel(state.selectedCategory || ALL_CATEGORIES)];

  if (state.favoriteOnly) {
    condition.push("お気に入り");
  }
  if (state.cardListSearchText.trim()) {
    condition.push("検索結果");
  }

  elements.cardListCondition.textContent = condition.join(" / ");
  elements.cardListCount.textContent = `${cards.length}件`;
  elements.cardListEmpty.classList.toggle("hidden", cards.length > 0);
  elements.cardList.classList.toggle("hidden", cards.length === 0);

  if (cards.length === 0) {
    elements.cardListEmpty.textContent = state.cardListSearchText.trim()
      ? "検索条件に一致する問題はありません。"
      : state.favoriteOnly
        ? "このカテゴリにはお気に入り登録された問題がありません。"
        : "該当する問題はありません。";
    elements.cardList.replaceChildren();
    return;
  }

  const rows = cards.map(card => {
    const item = document.createElement("li");
    item.className = "card-list-item";

    const favoriteButton = document.createElement("button");
    const favorite = isFavoriteCard(card);
    favoriteButton.className = "card-list-favorite";
    favoriteButton.type = "button";
    favoriteButton.textContent = favorite ? "★" : "☆";
    favoriteButton.setAttribute("aria-pressed", String(favorite));
    favoriteButton.setAttribute(
      "aria-label",
      favorite ? `No.${card.listNumber}をお気に入りから解除` : `No.${card.listNumber}をお気に入りに登録`
    );
    favoriteButton.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const scrollTop = window.scrollY;
      toggleFavoriteCard(card);
      renderCardList();
      requestAnimationFrame(() => window.scrollTo({ top: scrollTop, behavior: "auto" }));
    });

    const openButton = document.createElement("button");
    openButton.className = "card-list-open";
    openButton.type = "button";
    openButton.setAttribute("aria-label", `No.${card.listNumber} ${cardListExcerpt(card.question)}をカードで開く`);

    const number = document.createElement("span");
    number.className = "card-list-number";
    number.textContent = `No.${card.listNumber}`;

    const question = document.createElement("strong");
    question.className = "card-list-question";
    question.textContent = cardListExcerpt(card.question);

    const answer = document.createElement("span");
    answer.className = "card-list-answer";
    answer.textContent = cardListExcerpt(card.answer);

    openButton.append(number, question, answer);
    openButton.addEventListener("click", () => openCardFromList(card));
    item.append(favoriteButton, openButton);
    return item;
  });

  elements.cardList.replaceChildren(...rows);
}

function openCardFromList(card) {
  state.cardListScrollTop = window.scrollY;
  selectCategory(state.selectedCategory || ALL_CATEGORIES, favoriteCardKey(card));
}

function renderPrintReviewFilters() {
  setSelectOptions(elements.printYearFilter, uniqueValues(state.pastQuestions, "year"), "すべて", formatYear);
  setSelectOptions(elements.printSubjectFilter, uniqueValues(state.pastQuestions, "subject"), "すべて", value => subjectLabels[value] ?? value);
  setSelectOptions(elements.printReviewStatusFilter, uniqueValues(state.pastQuestions, "reviewStatus"), "すべて");

  hideFormulaListInterface();
  elements.modeView.classList.add("hidden");
  elements.categoryView.classList.add("hidden");
  elements.pastBrowseView.classList.add("hidden");
  elements.pastFilterView.classList.add("hidden");
  elements.studyView.classList.add("hidden");
  elements.pastStudyView.classList.add("hidden");
  elements.emptyView.classList.add("hidden");
  elements.printReviewView.classList.remove("hidden");
  elements.backToCategories.classList.remove("hidden");
  elements.shuffleButton.disabled = true;
  hideDebugMeta();
}

function uniqueValues(items, key) {
  return [...new Set(items.map(item => item[key]).filter(Boolean))].sort((a, b) => {
    if (key === "year") {
      return yearSortValue(b) - yearSortValue(a);
    }
    return String(a).localeCompare(String(b), "ja");
  });
}

function yearSortValue(year) {
  if (/^r\d+$/.test(year)) {
    return 300 + Number(year.slice(1));
  }

  if (/^h\d+$/.test(year)) {
    return 200 + Number(year.slice(1));
  }

  return 0;
}

function setSelectOptions(select, values, allLabel, labelFor = value => value) {
  const previousValue = select.value;
  select.replaceChildren();

  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = allLabel;
  select.append(allOption);

  values.forEach(value => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = labelFor(value);
    select.append(option);
  });

  if ([...select.options].some(option => option.value === previousValue)) {
    select.value = previousValue;
  }
}

function renderPrintReviewPages() {
  const questions = filteredPrintQuestions();
  const mathTargets = [];

  elements.printReviewCount.textContent = `${questions.length}問`;
  elements.printReviewPages.replaceChildren(...questions.map(question => renderPrintQuestionPage(question, mathTargets)));

  if (window.MathJax?.typesetPromise && mathTargets.length > 0) {
    MathJax.typesetPromise(mathTargets).catch(error => console.error(error));
  }
}

function filteredPrintQuestions() {
  const year = elements.printYearFilter.value;
  const subject = elements.printSubjectFilter.value;
  const reviewStatus = elements.printReviewStatusFilter.value;

  return state.pastQuestions.filter(question => (
    (!year || question.year === year)
    && (!subject || question.subject === subject)
    && (!reviewStatus || question.reviewStatus === reviewStatus)
  ));
}

function renderPrintQuestionPage(question, mathTargets) {
  const article = document.createElement("article");
  article.className = "print-question-page";

  const header = document.createElement("header");
  header.className = "print-question-header";
  header.append(
    textBlock("年度", formatYear(question.year)),
    textBlock("試験区分", stageLabels[question.stage] ?? question.stage ?? "-"),
    textBlock("科目", subjectLabels[question.subject] ?? question.subject),
    textBlock("問題番号", `問${question.questionNo || "-"}`),
    textBlock("question_type", question.questionType || "calculation"),
    textBlock("review_status", question.reviewStatus || "draft")
  );

  const top = document.createElement("section");
  top.className = "print-question-top";
  appendPrintSection(top, "問題文", printQuestionText(question), mathTargets);
  appendPrintImage(top, question);

  const bottom = document.createElement("section");
  bottom.className = "print-question-bottom";
  renderPrintAnswerSections(bottom, question, mathTargets);
  appendPrintSection(bottom, "公式解答参照", question.official_answer_ref, mathTargets);
  appendPrintSection(bottom, "公式ID", question.formula_ids, mathTargets);
  appendPrintSection(bottom, "出典", question.source, mathTargets);
  appendPrintSection(bottom, "注釈", question.annotation, mathTargets);

  article.append(header, top, bottom);
  return article;
}

function printQuestionText(question) {
  if (question.questionType === "fill_blank") {
    return blankedQuestionText(question);
  }

  return question.questionText || "未入力です。";
}

function appendPrintImage(target, question) {
  const paths = imageList(question.questionImage);
  if (paths.length === 0) {
    return;
  }

  const section = document.createElement("section");
  section.className = "print-section print-image-section";
  const heading = document.createElement("h3");
  heading.textContent = "問題図";
  const images = paths.map((path, index) => {
    const image = document.createElement("img");
    image.className = "print-question-image";
    image.alt = `問題図${index + 1}`;
    setImageSource(image, path);
    return image;
  });
  section.append(heading, ...images);
  target.append(section);
}

function renderPrintAnswerSections(target, question, mathTargets) {
  if (question.questionType === "essay") {
    if (question.subQuestions.length > 0) {
      question.subQuestions.forEach((subQuestion, index) => {
        const section = document.createElement("section");
        section.className = "print-sub-question";
        const heading = document.createElement("h3");
        heading.textContent = subQuestion.label || `小問(${index + 1})`;
        section.append(heading);
        appendPrintSection(section, "模範解答", subQuestion.answer, mathTargets);
        appendPrintAnswerImages(section, { answerImages: subQuestion.answerImages });
        target.append(section);
      });
    } else {
      appendPrintSection(target, "模範解答", question.final_answer || question.model_answer, mathTargets);
    }
    appendPrintAnswerImages(target, question);
    appendPrintSection(target, "補足", question.supplement || question.explanation, mathTargets);
    appendPrintSection(target, "学習ポイント", question.study_tips, mathTargets);
    return;
  }

  if (question.questionType === "fill_blank") {
    appendPrintSection(target, "空欄状態の問題文", blankedQuestionText(question), mathTargets);
    appendPrintSection(target, "解答を埋めた問題文", filledQuestionText(question), mathTargets);
    appendPrintSection(target, "blank_answers", question.blankAnswersText, mathTargets);
    appendPrintSection(target, "補足", question.supplement || question.explanation, mathTargets);
    appendPrintSection(target, "解答", question.final_answer, mathTargets);
    appendPrintAnswerImages(target, question);
    return;
  }

  appendPrintSection(target, "使用公式", question.formulas, mathTargets);
  appendPrintSection(target, "解答方針", question.answer_policy, mathTargets);
  appendPrintSection(target, "計算過程", question.calculation_tips, mathTargets);
  appendPrintSection(target, "学習ポイント", question.study_tips, mathTargets);
  appendPrintSection(target, "解答", question.final_answer, mathTargets);
  appendPrintAnswerImages(target, question);

  question.subQuestions.forEach((subQuestion, index) => {
    const section = document.createElement("section");
    section.className = "print-sub-question";
    const heading = document.createElement("h3");
    heading.textContent = subQuestion.label || `小問(${index + 1})`;
    section.append(heading);
    appendPrintSection(section, "使用公式", subQuestion.formulas, mathTargets);
    appendPrintSection(section, "計算過程", subQuestionSectionText(subQuestion, "calculation"), mathTargets);
    appendPrintSection(section, "解答", subQuestion.answer, mathTargets);
    appendPrintAnswerImages(section, { answerImages: subQuestion.answerImages });
    target.append(section);
  });
}

function appendPrintAnswerImages(target, question) {
  if (!question.answerImages || question.answerImages.length === 0) {
    return;
  }

  const section = document.createElement("section");
  section.className = "print-section print-answer-image-section";
  const heading = document.createElement("h3");
  heading.textContent = "解答図";
  section.append(heading, ...question.answerImages.map((path, index) => {
    const image = document.createElement("img");
    image.className = "print-question-image";
    image.alt = `解答図${index + 1}`;
    setImageSource(image, path);
    return image;
  }));
  target.append(section);
}

function appendPrintSection(target, title, text, mathTargets) {
  if (!text) {
    return;
  }

  const section = document.createElement("section");
  section.className = "print-section";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const body = document.createElement("div");
  body.className = "print-section-body math";
  body.innerHTML = mathMarkup(wrapAnswerText(text));
  section.append(heading, body);
  target.append(section);
  mathTargets.push(body);
}

function textBlock(label, value) {
  const block = document.createElement("div");
  block.className = "print-meta-item";
  const labelElement = document.createElement("span");
  labelElement.textContent = label;
  const valueElement = document.createElement("strong");
  valueElement.textContent = value || "-";
  block.append(labelElement, valueElement);
  return block;
}

async function printReviewPages() {
  if (window.MathJax?.typesetPromise) {
    await MathJax.typesetPromise([...elements.printReviewPages.querySelectorAll(".math")]);
  }
  window.print();
}

function renderPastQuestion() {
  const questions = currentPastQuestions();

  if (questions.length === 0) {
    showEmpty("denken_questions.tsvに表示できる問題がありません。");
    return;
  }

  const question = questions[state.pastIndex];
  const tabs = pastTabsFor(question);
  const selectedIndex = Math.min(state.pastStep, tabs.length - 1);
  state.pastStep = Math.max(selectedIndex, 0);
  const tab = tabs[state.pastStep];
  const waitsForTap = waitsForAnswerTap(question);
  const progressiveBlankKeys = blankKeysInQuestionOrder(question);
  const usesProgressiveBlanks = question.questionType === "fill_blank"
    && progressiveBlankKeys.length > 0 && question.stage !== "first";

  if (usesProgressiveBlanks) {
    state.pastTabsRevealed = state.revealedBlankCount >= progressiveBlankKeys.length;
  }

  elements.pastCounter.textContent = `${state.pastIndex + 1} / ${questions.length}`;
  elements.pastSubject.textContent = `${formatYear(question.year)} ${subjectLabels[question.subject] ?? question.subject} 問${question.questionNo}`;
  updatePastFavoriteButton(question);
  renderDebugMeta(question);
  elements.pastPreviousButton.disabled = state.pastIndex === 0;
  elements.pastNextButton.textContent = state.pastIndex === questions.length - 1 ? "最初へ" : "次へ";
  elements.shuffleButton.disabled = true;
  const problemRender = renderPastProblem(question);
  setProgressiveBlankTapState(usesProgressiveBlanks && !state.pastTabsRevealed);

  if (waitsForTap && !state.pastTabsRevealed) {
    elements.pastTabs.classList.add("hidden");
    elements.pastTabs.replaceChildren();
    renderAnswerPlaceholder(elements.pastAnswerContent, question);
    return problemRender;
  }

  renderPastTabs(tabs);
  renderPastTabContent(question, tab);
  return problemRender;
}

function waitsForAnswerTap(question) {
  return question.questionType === "fill_blank";
}

function hasFirstExamSubAnswers(question) {
  return question?.stage === "first" && question.questionType === "fill_blank"
    && question.subQuestions.length > 0;
}

function isFirstExamFillBlank(question) {
  return question?.stage === "first" && question.questionType === "fill_blank";
}

function pastTabsFor(question) {
  let tabs;
  if (question.questionType === "fill_blank") {
    tabs = hasFirstExamSubAnswers(question)
      ? [{ key: "calculation_questions", label: "解答過程" }]
      : tabsWithContent(question, fillBlankSteps);
    if (!hasFirstExamSubAnswers(question) && question.subQuestions.length > 0) {
      tabs = [...tabs, { key: "calculation_questions", label: "小問" }];
    }
  } else if (question.questionType === "essay") {
    tabs = [{
      key: "essay_questions",
      label: "小問"
    }];
  } else {
    tabs = calculationTabsFor(question);
  }

  return question.annotation
    ? [...tabs, { key: "annotation", label: "注釈" }]
    : tabs;
}

function tabsWithContent(question, tabs) {
  const filteredTabs = tabs.filter(tab => tabHasContent(question, tab));
  return filteredTabs.length > 0 ? filteredTabs : tabs.slice(0, 1);
}

function tabHasContent(question, tab) {
  if (tab.key === "supplement_only") {
    return Boolean(question.supplement || question.explanation || question.study_tips);
  }

  if (tab.key === "blank_answers_list") {
    return Boolean(Object.keys(question.blankAnswers).length > 0 || question.final_answer);
  }

  if (tab.key === "filled_question") {
    return Boolean(question.questionText || question.final_answer || question.answerImages.length > 0);
  }

  if (tab.key === "final_answer" || tab.key === "model_answer") {
    return Boolean(question[tab.key] || question.answerImages.length > 0);
  }

  return Boolean(question[tab.key]);
}

function calculationTabsFor(question) {
  return [{
    key: "calculation_questions",
    label: "小問"
  }];
}

function renderDebugMeta() {
  hideDebugMeta();
}

function hideDebugMeta() {
  elements.debugMeta.textContent = "";
  elements.debugMeta.classList.add("hidden");
  elements.pastDebugMeta.textContent = "";
  elements.pastDebugMeta.classList.add("hidden");
  elements.pastReviewStatus.textContent = "";
  elements.pastReviewStatus.classList.add("hidden");
}

function renderPastProblem(question) {
  let problemRender = Promise.resolve();
  const imageOnly = question.stage === "first" && !question.questionText;
  const firstExamImage = imageOnly && Boolean(question.questionImage);
  elements.pastQuestionPanel.classList.toggle("first-exam-image-question", firstExamImage);
  elements.pastQuestionTextLabel.classList.toggle("hidden", imageOnly);
  elements.pastQuestionText.classList.toggle("hidden", imageOnly);
  elements.pastQuestionImageLabel.textContent = question.stage === "first" ? "問題" : "問題図";

  if (question.questionText) {
    if (question.questionType === "fill_blank" && blankKeysInQuestionOrder(question).length > 0
      && !hasFirstExamSubAnswers(question)) {
      problemRender = renderProgressiveFillBlankQuestion(elements.pastQuestionText, question);
    } else {
      const text = question.questionType === "fill_blank" ? blankedQuestionText(question) : question.questionText;
      renderMath(elements.pastQuestionText, text);
    }
  } else if (imageOnly) {
    elements.pastQuestionText.textContent = "";
  } else {
    elements.pastQuestionText.textContent = "問題文は画像を確認してください。";
  }

  elements.pastQuestionImage.textContent = "";
  elements.pastQuestionImage.classList.remove("past-question-image-full-height");
  const imagePaths = imageList(question.questionImage);

  if (imagePaths.length === 0) {
    elements.pastQuestionImage.closest(".past-question-panel").classList.add("no-question-image");
    elements.pastQuestionImageLabel.classList.add("hidden");
    elements.pastQuestionImage.classList.add("hidden");
    return problemRender;
  }

  elements.pastQuestionImage.closest(".past-question-panel").classList.remove("no-question-image");
  elements.pastQuestionImageLabel.classList.remove("hidden");
  elements.pastQuestionImage.classList.remove("hidden");

  const images = imagePaths.map((path, index) => {
    const image = document.createElement("img");
    image.className = "past-question-img";
    if (isFitWidthQuestionFigure(question)) {
      image.classList.add("past-question-img-fit-width");
      elements.pastQuestionImage.classList.add("past-question-image-full-height");
    }
    if (isTallQuestionFigure(question)) {
      image.classList.add("past-question-img-tall");
      elements.pastQuestionImage.classList.add("past-question-image-full-height");
    }
    if (hasTrimmedImageBorder(path)) {
      image.classList.add("image-trim-border");
    }
    image.alt = `過去問の問題図${index + 1}`;
    setImageSource(image, path);
    if (firstExamImage) {
      image.classList.add("first-exam-page");
      image.alt = `一次試験の問題 ${index + 1}ページ目`;
      const link = document.createElement("a");
      link.className = "first-exam-page-link";
      link.href = imageAssetUrl(path);
      link.target = "_blank";
      link.rel = "noopener";
      link.setAttribute("aria-label", `${image.alt}を拡大して開く`);
      link.title = "拡大して開く";
      link.addEventListener("click", event => event.stopPropagation());
      link.append(image);
      return link;
    }
    return image;
  });
  elements.pastQuestionImage.append(...images);
  return problemRender;
}

function isFitWidthQuestionFigure(question) {
  return [
    "h30_second_kikai_seigyo_q03",
    "h30_second_kikai_seigyo_q04",
    "h30_second_denryoku_kanri_q02",
    "h28_second_kikai_seigyo_q03",
    "h28_second_denryoku_kanri_q06",
    "h27_second_denryoku_kanri_q03",
    "r06_second_kikai_seigyo_q03",
    "r06_second_denryoku_kanri_q04",
    "r05_second_kikai_seigyo_q02",
    "r05_second_kikai_seigyo_q03",
    "r05_second_kikai_seigyo_q04",
    "r05_second_denryoku_kanri_q03",
    "r05_second_denryoku_kanri_q04",
    "r02_second_denryoku_kanri_q03",
    "r03_second_denryoku_kanri_q05",
    "r01_second_denryoku_kanri_q03",
    "r01_second_denryoku_kanri_q04"
  ].includes(question.id);
}

function isTallQuestionFigure(question) {
  return [
    "h29_second_kikai_seigyo_q04",
    "h29_second_kikai_seigyo_q03",
    "h27_second_kikai_seigyo_q03",
    "h26_second_kikai_seigyo_q02",
    "h26_second_kikai_seigyo_q03",
    "h25_second_kikai_seigyo_q03",
    "r02_second_kikai_seigyo_q03",
    "r02_second_denryoku_kanri_q06"
  ].includes(question.id);
}

function hasTrimmedImageBorder(path) {
  const normalizedPath = String(path || "").replace(/\.(?:png|webp)$/i, "");
  return [
    "data/questions/r02/second/figures/kikai_seigyo_q03_fig",
    "data/questions/r02/second/figures/kikai_seigyo_q03_answer_fig1",
    "data/questions/r02/second/figures/kikai_seigyo_q04_fig",
    "data/questions/r01/second/figures/kikai_seigyo_q03_fig",
    "data/questions/r01/second/figures/kikai_seigyo_q04_fig",
    "data/questions/r01/second/figures/denryoku_kanri_q04_answer_fig1",
    "data/questions/r01/second/figures/denryoku_kanri_q05_answer_fig1"
  ].includes(normalizedPath);
}

function renderPastTabs(tabs) {
  if (tabs.length <= 1) {
    elements.pastTabs.classList.add("hidden");
    elements.pastTabs.replaceChildren();
    return;
  }

  elements.pastTabs.classList.remove("hidden");
  elements.pastTabs.replaceChildren(...tabs.map((tab, index) => {
    const button = document.createElement("button");
    button.className = "past-tab";
    button.type = "button";
    button.textContent = tab.label;
    button.setAttribute("aria-selected", index === state.pastStep ? "true" : "false");
    button.addEventListener("click", () => {
      state.pastStep = index;
      renderPastQuestion();
    });
    return button;
  }));
}

function renderPastTabContent(question, tab) {
  if (tab.key === "annotation") {
    renderMath(elements.pastAnswerContent, wrapAnswerText(question.annotation));
    return;
  }

  if (tab.key === "calculation_questions") {
    renderCalculationContent(elements.pastAnswerContent, question);
    return;
  }

  if (tab.key === "essay_questions") {
    renderEssayContent(elements.pastAnswerContent, question);
    return;
  }

  if (tab.key === "blank_question") {
    renderMath(elements.pastAnswerContent, wrapAnswerText(blankedQuestionText(question)));
    return;
  }

  if (tab.key === "blank_answers_list") {
    const shouldIncludeFilledQuestion = question.id !== "r03_second_denryoku_kanri_q05"
      && /\([A-Z]\)\s*[:：]/.test(question.final_answer || "");
    const answerText = shouldIncludeFilledQuestion
      ? `${filledQuestionText(question)}\n\n${blankAnswersListText(question)}`
      : blankAnswersListText(question);
    renderAnswerTextWithImages(elements.pastAnswerContent, answerText, null);
    return;
  }

  if (tab.key === "filled_question") {
    renderAnswerTextWithImages(elements.pastAnswerContent, filledQuestionText(question), null);
    return;
  }

  if (tab.key === "supplement_only") {
    renderMath(elements.pastAnswerContent, wrapAnswerText(question.supplement || question.explanation || question.study_tips || "未入力です。"));
    return;
  }

  const shouldShowAnswerImages = ["final_answer", "model_answer"].includes(tab.key);
  renderAnswerTextWithImages(elements.pastAnswerContent, question[tab.key] || "未入力です。", shouldShowAnswerImages ? question : null);
}

function renderAnswerTextWithImages(target, text, question) {
  target.textContent = "";
  const body = document.createElement("div");
  body.className = "math";
  body.innerHTML = mathMarkup(wrapAnswerText(text));
  target.append(body);
  appendAnswerImages(target, question?.answerImages);

  if (window.MathJax?.typesetPromise) {
    typesetFittedMath([body]).catch(error => console.error(error));
  }
}

function renderAnswerPlaceholder(target, question) {
  target.textContent = "";
  target.classList.remove("sub-question-content");

  const button = document.createElement("button");
  button.className = "answer-reveal-button";
  button.type = "button";
  const blankKeys = blankKeysInQuestionOrder(question);

  if (question.questionType === "fill_blank" && blankKeys.length > 0
    && !isFirstExamFillBlank(question)) {
    const nextKey = blankKeys[state.revealedBlankCount];
    const number = nextKey?.replace(/^blank/, "") || state.revealedBlankCount + 1;
    button.textContent = `空欄${blankDisplayLabel(question, number)}を表示（${state.revealedBlankCount}/${blankKeys.length}）`;
  } else {
    button.textContent = "タップして解答タブを表示";
  }

  target.append(button);
}

function handlePastQuestionTap(event) {
  if (event.target.closest("button, a, input, select, textarea, summary")) {
    return;
  }

  const question = currentPastQuestions()[state.pastIndex];
  if (question?.questionType === "fill_blank" && blankKeysInQuestionOrder(question).length > 0
    && !isFirstExamFillBlank(question)) {
    revealNextBlank();
  } else if (isFirstExamFillBlank(question)) {
    revealPastTabs();
  }
}

function handlePastAnswerTap() {
  const question = currentPastQuestions()[state.pastIndex];

  if (question?.questionType === "fill_blank" && blankKeysInQuestionOrder(question).length > 0
    && !isFirstExamFillBlank(question)) {
    revealNextBlank();
    return;
  }

  revealPastTabs();
}

async function revealNextBlank() {
  if (state.mode !== "past" || state.blankRevealInProgress) {
    return;
  }

  const question = currentPastQuestions()[state.pastIndex];
  const blankKeys = blankKeysInQuestionOrder(question);

  if (question?.questionType !== "fill_blank" || state.revealedBlankCount >= blankKeys.length) {
    return;
  }

  state.blankRevealInProgress = true;
  state.revealedBlankCount += 1;
  state.pastTabsRevealed = state.revealedBlankCount >= blankKeys.length;

  try {
    await Promise.resolve(renderPastQuestion());
  } finally {
    state.blankRevealInProgress = false;
  }
}

function revealPastTabs() {
  if (state.mode !== "past") {
    return;
  }

  const question = currentPastQuestions()[state.pastIndex];

  if (!question || !waitsForAnswerTap(question) || state.pastTabsRevealed) {
    return;
  }

  state.pastTabsRevealed = true;
  renderPastQuestion();
}

function renderCalculationContent(target, question) {
  target.textContent = "";
  target.classList.add("sub-question-content");

  const fragment = document.createDocumentFragment();
  const mathTargets = [];
  const subQuestions = subQuestionsForDisplay(question);

  subQuestions.forEach((subQuestion, index) => {
    appendSubQuestionDetails(fragment, mathTargets, subQuestion, index);
  });

  target.append(fragment);
  appendAnswerImages(target, question.answerImages);

  if (window.MathJax?.typesetPromise) {
    typesetFittedMath(mathTargets).catch(error => console.error(error));
  }
}

function renderEssayContent(target, question) {
  target.textContent = "";
  target.classList.add("sub-question-content");

  const fragment = document.createDocumentFragment();
  const mathTargets = [];
  const subQuestions = essaySubQuestionsForDisplay(question);

  subQuestions.forEach((subQuestion, index) => {
    appendSubQuestionDetails(fragment, mathTargets, subQuestion, index);
  });

  target.append(fragment);
  appendAnswerImages(target, question.answerImages);

  if (window.MathJax?.typesetPromise) {
    typesetFittedMath(mathTargets).catch(error => console.error(error));
  }
}

function subQuestionsForDisplay(question) {
  if (question.subQuestions.length > 0) {
    if (question.id === "r04_second_denryoku_kanri_q01") {
      return question.subQuestions.map((subQuestion, index) => ({
        ...subQuestion,
        label: /^\(\d+\)/.test(subQuestion.label)
          ? subQuestion.label
          : `(${index + 1}) ${subQuestion.label}`
      }));
    }
    return question.subQuestions;
  }

  return [{
    label: "解答",
    policy: question.answer_policy,
    formulas: question.formulas,
    calculation: question.calculation_tips,
    tips: question.study_tips,
    answer: question.final_answer
  }];
}

function essaySubQuestionsForDisplay(question) {
  if (question.subQuestions.length > 0) {
    return question.subQuestions;
  }

  const labels = splitNumberedBlocks(question.questionText).map(item => item.text);
  const answers = splitNumberedBlocks(question.final_answer || question.model_answer);

  if (labels.length > 0 && answers.length > 0) {
    return labels.map((label, index) => ({
      label,
      policy: "",
      formulas: "",
      calculation: "",
      tips: "",
      answer: answers[index]?.text || "",
      answerImages: []
    })).filter(item => item.answer || item.label);
  }

  return [{
    label: "模範解答",
    policy: "",
    formulas: "",
    calculation: "",
    tips: "",
    answer: question.final_answer || question.model_answer || "未入力です。",
    answerImages: question.answerImages
  }];
}

function splitNumberedBlocks(text) {
  const source = (text || "").trim();
  if (!source) {
    return [];
  }

  const matches = [...source.matchAll(/(?:^|\n)\s*\((\d+)\)\s*/g)];
  if (matches.length === 0) {
    return [];
  }

  return matches.map((match, index) => {
    const start = match.index + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1].index : source.length;
    return {
      number: match[1],
      text: `(${match[1]}) ${source.slice(start, end).trim()}`
    };
  });
}

function appendSubQuestionDetails(fragment, mathTargets, subQuestion, index) {
  const details = document.createElement("details");
  details.className = "sub-question-details";

  const summary = document.createElement("summary");
  summary.className = "sub-question-summary math";
  summary.innerHTML = mathMarkup(wrapAnswerText(subQuestion.label || `小問${index + 1}`));
  mathTargets.push(summary);

  const content = document.createElement("div");
  content.className = "sub-question-expanded";

  renderSubQuestionSections(content, subQuestion, mathTargets);
  details.append(summary, content);
  fragment.append(details);
}

function renderSubQuestionSections(target, subQuestion, mathTargets) {
  subQuestionSections.forEach(section => {
    const sectionText = subQuestionSectionText(subQuestion, section.key);
    const hasAnswerImages = section.key === "answer" && subQuestion.answerImages.length > 0;

    if (!sectionText && !hasAnswerImages) {
      return;
    }

    const sectionElement = document.createElement("section");
    sectionElement.className = "sub-answer-section";

    const heading = document.createElement("h3");
    heading.textContent = section.label;

    const body = document.createElement("div");
    body.className = "sub-answer-body math";
    body.innerHTML = mathMarkup(wrapAnswerText(sectionText));

    sectionElement.append(heading, body);
    if (hasAnswerImages) {
      appendAnswerImages(sectionElement, subQuestion.answerImages);
    }
    target.append(sectionElement);
    mathTargets.push(body);
  });
}

function appendAnswerImages(target, images) {
  if (!images || images.length === 0) {
    return;
  }

  const section = document.createElement("section");
  section.className = "answer-image-section";
  const heading = document.createElement("h3");
  heading.textContent = "解答図";
  section.append(heading, ...images.map((path, index) => {
    const image = document.createElement("img");
    image.className = "answer-image";
    if (hasTrimmedImageBorder(path)) {
      image.classList.add("image-trim-border");
    }
    image.alt = `解答図${index + 1}`;
    setImageSource(image, path);
    return image;
  }));
  target.append(section);
}

function subQuestionSectionText(subQuestion, key) {
  if (key === "calculation") {
    return [subQuestion.policy, subQuestion.calculation, subQuestion.tips]
      .filter(Boolean)
      .join("\n\n");
  }

  return subQuestion[key];
}

function renderQuestionStep(target, question) {
  target.classList.remove("question-image-content");

  if (question.questionText) {
    renderMath(target, question.questionText);
    return;
  }

  if (question.questionImage) {
    renderQuestionImage(target, question.questionImage);
    return;
  }

  renderMath(target, "未入力です。");
}

function renderFillBlankQuestion(target, question, filled) {
  target.classList.remove("question-image-content");

  if (question.questionText) {
    renderMath(target, filled ? filledQuestionText(question) : blankedQuestionText(question));
    return;
  }

  if (question.questionImage) {
    renderQuestionImage(target, question.questionImage);
    return;
  }

  renderMath(target, "未入力です。");
}

function blankKeysInQuestionOrder(question) {
  const keys = [];
  const seen = new Set();

  for (const match of String(question?.questionText || "").matchAll(/【(blank\d+)】/g)) {
    const key = match[1];
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }

  return keys;
}

function renderProgressiveFillBlankQuestion(target, question) {
  target.textContent = "";
  target.classList.remove("sub-question-content");

  const wrapper = document.createElement("span");
  wrapper.className = "progressive-blank-text";
  const questionText = question.questionText || "未入力です。";
  const blankKeys = blankKeysInQuestionOrder(question);
  const blankIndexes = new Map(blankKeys.map((key, index) => [key, index]));
  const revealedKeys = new Set(blankKeys.slice(0, state.revealedBlankCount));
  const pattern = /【(blank\d+)】/g;
  let cursor = 0;

  for (const match of questionText.matchAll(pattern)) {
    appendProgressiveMathText(wrapper, questionText.slice(cursor, match.index));

    const key = match[1];
    const number = key.replace(/^blank/, "");
    const blank = document.createElement("span");
    blank.className = "blank-answer";
    blank.dataset.blankIndex = String(blankIndexes.get(key) ?? 0);
    blank.classList.toggle("revealed", revealedKeys.has(key));

    const label = document.createElement("span");
    label.className = "blank-label";
    label.textContent = `【空欄${blankDisplayLabel(question, number)}】`;

    const value = document.createElement("span");
    value.className = "blank-value";
    const answer = Object.prototype.hasOwnProperty.call(question.blankAnswers, key)
      ? question.blankAnswers[key]
      : "＿＿＿";
    value.innerHTML = mathMarkup(`【${answer}】`);

    blank.append(label, value);
    wrapper.append(blank);
    cursor = match.index + match[0].length;
  }

  appendProgressiveMathText(wrapper, questionText.slice(cursor));
  target.append(wrapper);

  if (window.MathJax?.typesetPromise) {
    return typesetFittedMath([target]).catch(error => console.error(error));
  }

  return Promise.resolve();
}

function appendProgressiveMathText(target, text) {
  if (!text) {
    return;
  }

  const segment = document.createElement("span");
  segment.innerHTML = mathMarkup(text);
  target.append(segment);
}

function setProgressiveBlankTapState(active) {
  elements.pastQuestionPanel.classList.toggle("progressive-blank-tap-target", active);
  elements.pastAnswerContent.classList.toggle("progressive-blank-tap-target", active);
}

function resetProgressiveBlankState() {
  state.revealedBlankCount = 0;
  state.blankRevealInProgress = false;
}

function blankedQuestionText(question) {
  return (question.questionText || "未入力です。").replace(/【blank(\d+)】/g, (_match, number) => {
    return `【空欄${blankDisplayLabel(question, number)}】`;
  });
}

function filledQuestionText(question) {
  return (question.questionText || "未入力です。").replace(/【(blank\d+)】/g, (_match, key) => {
    return question.blankAnswers[key] ?? "＿＿＿";
  });
}

function blankAnswersListText(question) {
  const answers = Object.entries(question.blankAnswers)
    .map(([key, answer]) => {
      const number = key.replace(/^blank/, "");
      return `空欄${blankDisplayLabel(question, number)}: ${answer}`;
    });

  if (answers.length > 0) {
    return answers.join("\n");
  }

  return question.final_answer || "未入力です。";
}

function blankDisplayLabel(question, number) {
  if (question.id === "h23_second_denryoku_kanri_q05"
    || /\([A-Z]\)\s*[:：]/.test(question.final_answer || "")) {
    const index = Number(number) - 1;
    return index >= 0 && index < 26 ? String.fromCharCode(65 + index) : number;
  }

  return number;
}

function loadFavoriteKeys(storageKey) {
  try {
    const storedValue = window.localStorage.getItem(storageKey);

    if (!storedValue) {
      return new Set();
    }

    const parsedValue = JSON.parse(storedValue);

    if (!Array.isArray(parsedValue)) {
      throw new TypeError("お気に入りデータが配列ではありません。");
    }

    return new Set(parsedValue.filter(value => typeof value === "string" && value.length > 0));
  } catch (error) {
    console.warn("お気に入りデータを読み込めないため、空の状態で開始します。", error);

    try {
      window.localStorage.setItem(storageKey, "[]");
    } catch (storageError) {
      console.warn("localStorageを初期化できませんでした。お気に入りはメモリ上で保持します。", storageError);
    }

    return new Set();
  }
}

function loadFavoriteCardKeys() {
  return loadFavoriteKeys(FAVORITE_STORAGE_KEY);
}

function loadFavoriteQuestionIds() {
  return loadFavoriteKeys(PAST_FAVORITE_STORAGE_KEY);
}

function saveFavoriteKeys(storageKey, keys) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify([...keys]));
  } catch (error) {
    console.warn("お気に入りをlocalStorageへ保存できませんでした。メモリ上の状態は維持します。", error);
  }
}

function saveFavoriteCardKeys() {
  saveFavoriteKeys(FAVORITE_STORAGE_KEY, state.favoriteCardKeys);
}

function isFavoritePastQuestion(question) {
  return Boolean(question?.id) && state.favoriteQuestionIds.has(question.id);
}

function updatePastFavoriteButton(question) {
  const favorite = isFavoritePastQuestion(question);
  const label = favorite ? "この問題をお気に入りから解除" : "この問題をお気に入りに登録";
  elements.pastFavoriteButton.setAttribute("aria-pressed", String(favorite));
  elements.pastFavoriteButton.setAttribute("aria-label", label);
  elements.pastFavoriteButton.title = label;
  elements.pastFavoriteStar.textContent = favorite ? "★" : "☆";
}

function handlePastFavoriteButtonClick() {
  const question = currentPastQuestions()[state.pastIndex];
  if (!question?.id) {
    return;
  }

  if (isFavoritePastQuestion(question)) {
    state.favoriteQuestionIds.delete(question.id);
  } else {
    state.favoriteQuestionIds.add(question.id);
  }
  saveFavoriteKeys(PAST_FAVORITE_STORAGE_KEY, state.favoriteQuestionIds);

  if (state.pastFavoriteOnly && state.selectedPastFilter) {
    state.visiblePastQuestions = pastQuestionsForFilter(state.selectedPastFilter);
    if (state.visiblePastQuestions.length === 0) {
      state.selectedPastFilter = null;
      renderPastFilters();
      return;
    }
    state.pastIndex = Math.min(state.pastIndex, state.visiblePastQuestions.length - 1);
    state.pastStep = 0;
    state.pastTabsRevealed = false;
    resetProgressiveBlankState();
    renderPastQuestion();
    return;
  }

  updatePastFavoriteButton(question);
}

function favoriteCardKey(card) {
  if (card?.formulaId) {
    return `formula-id:${card.formulaId}`;
  }

  return `card-content:${JSON.stringify([
    card?.category ?? "",
    card?.question ?? "",
    card?.answer ?? ""
  ])}`;
}

function isFavoriteCard(card) {
  return Boolean(card) && state.favoriteCardKeys.has(favoriteCardKey(card));
}

function matchesCategory(card, category) {
  return category === ALL_CATEGORIES || card.category === category;
}

function getEligibleCards(category = state.selectedCategory) {
  return state.allCards.filter(card => (
    matchesCategory(card, category)
      && (!state.favoriteOnly || isFavoriteCard(card))
  ));
}

function countEligibleCards(category) {
  return getEligibleCards(category).length;
}

function countFavoriteCards(category = ALL_CATEGORIES) {
  return state.allCards.filter(card => matchesCategory(card, category) && isFavoriteCard(card)).length;
}

function updateFavoriteOnlyControls() {
  elements.favoriteOnlyToggle.checked = state.favoriteOnly;
  elements.cardListFavoriteOnlyToggle.checked = state.favoriteOnly;
  const category = state.selectedCategory || ALL_CATEGORIES;
  elements.favoriteOnlyCount.textContent = `（${countFavoriteCards(category)}）`;
}

function handleFavoriteOnlyChange(event) {
  state.favoriteOnly = event.target.checked;
  state.selectedCategory = null;
  state.cards = [];
  state.currentIndex = 0;
  state.showingAnswer = false;
  renderCategories();
}

function toggleFavoriteCard(card) {
  if (!card) {
    return false;
  }

  const key = favoriteCardKey(card);

  if (state.favoriteCardKeys.has(key)) {
    state.favoriteCardKeys.delete(key);
  } else {
    state.favoriteCardKeys.add(key);
  }

  saveFavoriteCardKeys();
  updateFavoriteOnlyControls();
  return state.favoriteCardKeys.has(key);
}

function handleFavoriteButtonClick(event) {
  event.preventDefault();
  event.stopPropagation();

  if (state.mode !== "formula") {
    return;
  }

  const card = state.cards[state.currentIndex];

  if (!card) {
    return;
  }

  toggleFavoriteCard(card);
  updateFavoriteButton(card);
}

function updateFavoriteButton(card = state.cards[state.currentIndex]) {
  if (state.mode !== "formula" || !card) {
    elements.favoriteButton.classList.add("hidden");
    elements.favoriteButton.disabled = true;
    return;
  }

  const favorite = isFavoriteCard(card);
  elements.favoriteButton.classList.remove("hidden");
  elements.favoriteButton.disabled = false;
  elements.favoriteButton.setAttribute("aria-pressed", String(favorite));
  elements.favoriteButton.setAttribute(
    "aria-label",
    favorite ? "このカードをお気に入りから解除" : "このカードをお気に入りに登録"
  );
  elements.favoriteStar.textContent = favorite ? "★" : "☆";
  elements.favoriteButtonText.textContent = favorite ? "お気に入り済み" : "お気に入り";
}

function renderCard() {
  if (state.cards.length === 0) {
    if (state.favoriteOnly) {
      showFavoriteEmpty();
    } else {
      showEmpty("選択したカテゴリにカードがありません。");
    }
    return;
  }

  const card = state.cards[state.currentIndex];
  const text = state.showingAnswer ? card.answer : card.question;

  elements.cardCounter.textContent = `${state.currentIndex + 1} / ${state.cards.length}`;
  elements.cardState.textContent = state.showingAnswer ? "回答表示中" : "出題中";
  elements.progressBar.max = state.cards.length;
  elements.progressBar.value = state.currentIndex + 1;
  elements.cardCategory.textContent = card.category ?? "";
  elements.modeLabel.textContent = state.showingAnswer ? "回答" : "問題";
  elements.tapHint.textContent = `タップして${state.showingAnswer ? "問題" : "回答"}を表示`;
  elements.explanationButton.classList.toggle("hidden", !(state.showingAnswer && card.explanation));
  elements.previousButton.disabled = state.currentIndex === 0;
  elements.nextButton.textContent = state.currentIndex === state.cards.length - 1 ? "最初へ" : "次へ";
  elements.shuffleButton.disabled = state.cards.length < 2;
  elements.cardButton.classList.remove("past-question-card");
  elements.cardContent.classList.remove("question-image-content");
  hideDebugMeta();
  updateFavoriteButton(card);

  renderMath(elements.cardContent, text);
}

function renderQuestionImage(target, imagePath) {
  target.textContent = "";
  target.classList.add("question-image-content");

  const image = document.createElement("img");
  image.className = "question-image";
  image.alt = "過去問の問題画像";
  setImageSource(image, imagePath);
  target.append(image);
}

function renderMath(target, text) {
  target.textContent = "";
  target.classList.remove("sub-question-content");

  const wrapper = document.createElement("span");
  wrapper.innerHTML = mathMarkup(text);
  target.append(wrapper);

  if (window.MathJax?.typesetPromise) {
    typesetFittedMath([target]).catch(error => {
      target.textContent = text;
      console.error(error);
    });
  }
}

function typesetFittedMath(targets) {
  return MathJax.typesetPromise(targets).then(() => fitMathToAvailableWidth(targets));
}

function fitMathToAvailableWidth(targets) {
  for (const target of targets) {
    if (!target?.isConnected) continue;

    for (const math of target.querySelectorAll('mjx-container[jax="SVG"]')) {
      const svg = math.querySelector("svg");
      if (!svg) continue;

      const area = math.closest(".sub-answer-body, .sub-question-summary, .past-question-text, .past-answer-content, .card-content") || target;
      const style = getComputedStyle(area);
      const available = area.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
        - (area.matches(".sub-question-summary") ? 16 : 0);
      if (available <= 0) continue;

      math.style.fontSize = "";
      svg.style.maxWidth = "none";
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const required = Math.max(math.getBoundingClientRect().width, svg.getBoundingClientRect().width, svg.scrollWidth);
        if (required <= available + 2) break;
        const currentSize = parseFloat(getComputedStyle(math).fontSize);
        math.style.fontSize = `${currentSize * available / required * 0.98}px`;
      }
    }
  }
}

function mathMarkup(text) {
  if (text.includes("\\(") || text.includes("\\[") || text.includes("$$") || text.includes("$")) {
    return escapeHTML(wrapLongDisplayEquations(String(text ?? ""))).replace(/\n/g, "<br>");
  }

  const normalizedText = String(text ?? "")
    .split("\n")
    .map(line => isRawLatexFormulaLine(line) ? line : targetAwareWrapText(line))
    .join("\n");
  return mathTextMarkup(normalizedText);
}

function wrapLongDisplayEquations(text) {
  return text.replace(/\\\[([\s\S]*?)\\\]/g, (block, expression) => {
    if (expression.length < 60 || /\\(?:begin|end)\b|&|\\\\/.test(expression)) return block;

    const tagMatch = expression.match(/\\tag\{[^{}]+\}\s*$/);
    const tag = tagMatch?.[0].trim() || "";
    let formula = tagMatch ? expression.slice(0, tagMatch.index).trim() : expression.trim();
    const labelMatch = formula.match(/^\\text\{([^{}]+)\}\\quad\s*/);
    const label = labelMatch ? `${labelMatch[1]}\n` : "";
    if (labelMatch) formula = formula.slice(labelMatch[0].length);
    const parts = [];
    const relations = [];
    let depth = 0;
    let fenceDepth = 0;
    let start = 0;
    for (let index = 0; index < formula.length; index += 1) {
      if (/^\\left\b/.test(formula.slice(index))) {
        fenceDepth += 1;
        index += 4;
        continue;
      }
      if (/^\\right\b/.test(formula.slice(index))) {
        fenceDepth -= 1;
        index += 5;
        continue;
      }
      if (formula[index] === "{" && formula[index - 1] !== "\\") depth += 1;
      if (formula[index] === "}" && formula[index - 1] !== "\\") depth -= 1;
      const relation = depth === 0 && fenceDepth === 0
        ? formula.slice(index).match(/^(=|\\(?:simeq|approx|rightarrow)(?![A-Za-z]))/)?.[0]
        : null;
      if (relation) {
        parts.push(formula.slice(start, index).trim());
        relations.push(relation);
        index += relation.length - 1;
        start = index + 1;
      }
    }
    parts.push(formula.slice(start).trim());
    const hasLongSum = relations.length === 1 && splitLongTerms(parts[1]).length > 1;
    if ((relations.length < 2 && !hasLongSum) || depth !== 0 || fenceDepth !== 0) {
      return label ? `${label}\\[${formula}${tag}\\]` : block;
    }
    if (parts.slice(1).some(part => !part)) return block;

    const rows = relations.flatMap((relation, index) => {
      const terms = splitLongTerms(parts[index + 1]);
      return [`&${relation}${terms[0]}`, ...terms.slice(1).map(term => `&${term}`)];
    });
    const lines = parts[0] + rows.map((row, index) => `${index ? "\\\\" : ""}${row}`).join("");
    return `${label}\\[\\begin{aligned}${lines}\\end{aligned}${tag}\\]`;
  });
}

function splitLongTerms(part) {
  if (part.length < 52) return [part];

  const terms = [];
  let braceDepth = 0;
  let parenDepth = 0;
  let fenceDepth = 0;
  let start = 0;
  for (let index = 0; index < part.length; index += 1) {
    if (/^\\left\b/.test(part.slice(index))) {
      fenceDepth += 1;
      index += 4;
      continue;
    }
    if (/^\\right\b/.test(part.slice(index))) {
      fenceDepth -= 1;
      index += 5;
      continue;
    }
    const character = part[index];
    if (character === "{" && part[index - 1] !== "\\") braceDepth += 1;
    if (character === "}" && part[index - 1] !== "\\") braceDepth -= 1;
    if (braceDepth === 0 && (character === "(" || character === ")")) {
      parenDepth += character === "(" ? 1 : -1;
    }
    if ((character === "+" || character === "-") && braceDepth === 0 && parenDepth === 0 && fenceDepth === 0
      && index > start && !/[=+\-^]\s*$/.test(part.slice(start, index))) {
      terms.push(part.slice(start, index).trim());
      start = index;
    }
  }
  terms.push(part.slice(start).trim());
  return terms.some(term => !term) ? [part] : terms;
}

function mathTextMarkup(text) {
  return String(text ?? "")
    .split("\n")
    .map(line => inlineFormulaMarkup(line))
    .join("<br>");
}

function inlineFormulaMarkup(line) {
  if (isRawLatexFormulaLine(line)) {
    return `\\(${escapeHTML(line.trim())}\\)`;
  }

  if (!looksLikeFormulaLine(line)) {
    return escapeHTML(line);
  }

  const formulaPattern = /(?:\((?:[^()\n]*?(?:[=×√]|[A-Z]\u0307|[A-Za-z]_[A-Za-z0-9{}]+|[₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ])[^()\n]*?)\))|(?:(?:\|?[A-Za-z]\u0307[₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]*\|?|[A-Za-z]+_[A-Za-z0-9{}]+|[A-Za-z][₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+|[A-Z]_[A-Za-z0-9{}]+|[A-Z][A-Za-z]*|[0-9.]+)\s*=\s*[^。\n、,，]*?(?:p\.u\.|MV・A|kV|A|%|(?=[。、,，\n]|$)))|(?:\|[A-Za-z]\u0307[₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]*\|\s*=\s*[^。\n、,，]*?(?:p\.u\.|MV・A|kV|A|%|(?=[。、,，\n]|$)))/g;
  let cursor = 0;
  let html = "";
  let matched = false;

  for (const match of line.matchAll(formulaPattern)) {
    const before = line.slice(cursor, match.index);
    const formula = match[0].startsWith("(") && match[0].endsWith(")") ? match[0].slice(1, -1) : match[0].trim();

    html += escapeHTML(before);
    html += formulaToMathHtml(formula);
    cursor = match.index + match[0].length;
    matched = true;
  }

  html += escapeHTML(line.slice(cursor));

  if (matched) {
    return html;
  }

  if (/^[\s\dA-Za-z₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ+\-*/=×√.^|%{}_,\u0307]+$/.test(line)) {
    return formulaToMathHtml(line);
  }

  return escapeHTML(line);
}

function isRawLatexFormulaLine(line) {
  return /\\[A-Za-z]+/.test(line);
}

function formulaToMathHtml(formula) {
  const parts = String(formula ?? "").split("=");

  if (parts.length <= 1) {
    return `\\(${formulaTextToLatex(formula)}\\)`;
  }

  return parts
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => `\\(${formulaTextToLatex(part)}\\)`)
    .join('<span class="formula-equals">=</span>');
}

function formulaTextToLatex(text) {
  return String(text ?? "")
    .replace(/([A-Za-z])_\{?([A-Za-z0-9]+)\}?/g, (_match, variable, subscript) => {
      if (variable.length !== 1) {
        return _match;
      }
      return `${variable}_{${subscript}}`;
    })
    .replace(/([A-Za-z])\u0307([₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+)/g, (_match, variable, subscript) => `\\dot{${variable}}_{${fromSubscript(subscript)}}`)
    .replace(/([A-Za-z])\u0307/g, (_match, variable) => `\\dot{${variable}}`)
    .replace(/([A-Za-z])([₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+)/g, (_match, variable, subscript) => `${variable}_{${fromSubscript(subscript)}}`)
    .replace(/([0-9.]+)\s*\/\s*([0-9.]+)/g, "\\frac{$1}{$2}")
    .replace(/([A-Za-z]_\{?[A-Za-z0-9]+\}?|[A-Za-z])\s*\/\s*([A-Za-z]_\{?[A-Za-z0-9]+\}?|[A-Za-z])/g, "\\frac{$1}{$2}")
    .replace(/√\s*([A-Za-z0-9.]+)/g, "\\sqrt{$1}")
    .replace(/×/g, "\\times ")
    .replace(/tanδ/g, "\\tan\\delta ")
    .replace(/ω/g, "\\omega ")
    .replace(/δ/g, "\\delta ")
    .replace(/\|([^|]+)\|/g, "\\lvert $1 \\rvert")
    .replace(/\s*(p\.u\.|MV・A|kV|A)\s*$/g, "\\,\\mathrm{$1}")
    .replace(/%/g, "\\%");
}

function targetAwareWrapText(text) {
  return normalizeFormulaText(normalizeNestedQuestionLabels(typeof text === "string" ? text : String(text ?? "")));
}

function wrapAnswerText(text) {
  const normalizedText = normalizeNestedQuestionLabels(String(text ?? ""));

  if (normalizedText.includes("\\(") || normalizedText.includes("\\[")) {
    return normalizedText.trim();
  }

  return cleanupWrappedLines(normalizedText
    .replace(/\s+\/\s+/g, "\n")
    .replace(/\s*、\s*(?=\()/g, "\n")
    .replace(/\s*。\s*(?=\()/g, "。\n")
    .replace(/\s*(?=\((?:dot|\\dot|\\frac|frac|sqrt|\\sqrt))/g, "\n")
    .replace(/(?<=\))\s*(?=\()/g, "\n")
    .replace(/。(?=[\\(A-Z0-9（])/g, "。\n")
    .replace(/、(?=[\\(A-Z0-9（])/g, "、\n")
    .replace(/(p\.u\.)(?=。|、|\s)/g, "$1\n")
    .replace(/(\\\([^)]{34,}\\\))/g, "\n$1\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim());
}

function normalizeNestedQuestionLabels(text) {
  return String(text ?? "")
    .replace(/(\(\d+\))、(?=\(\d+\))/g, "$1\u2060、\u2060")
    .replace(/\((\d+)\)(?:\s|<br\s*\/?>)+\(([a-z])\)/gi, "($1)($2)")
    .replace(/\((\d+)\)\(([a-z])\)/gi, "($1)\u2060($2)");
}

function cleanupWrappedLines(text) {
  return text
    .split("\n")
    .map(line => cleanWrappedLine(line.trim()))
    .filter(Boolean)
    .join("\n");
}

function cleanWrappedLine(line) {
  if (/^[。、,.，]+$/.test(line)) {
    return "";
  }

  if (!looksLikeFormulaLine(line)) {
    return line;
  }

  return line
    .replace(/^[。、,.，]\s*/, "")
    .replace(/\s*[。、，]+$/, "")
    .replace(/\s+\.$/, "")
    .trim();
}

function looksLikeFormulaLine(line) {
  return /[=×√]|p\.u\.|%|[A-Z]\u0307|_[A-Za-z0-9{]/.test(normalizeFormulaText(line));
}

function normalizeFormulaText(text) {
  return String(text ?? "")
    .replace(/\u000c\s*rac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\bfrac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\u000c\s*rac/g, "/")
    .replace(/\t\s*imes/g, "×")
    .replace(/\t\s*andelta/g, "tanδ")
    .replace(/\bandelta\b/g, "tanδ")
    .replace(/\bomega\b/g, "ω")
    .replace(/\bsqrt\{([^{}]+)\}/g, "√$1")
    .replace(/\\sqrt\{([^{}]+)\}/g, "√$1")
    .replace(/\\times/g, "×")
    .replace(/\\dot\{([A-Za-z])\}/g, "$1\u0307")
    .replace(/dot\{([A-Za-z])\}/g, "$1\u0307")
    .replace(/([A-Z]\u0307)_\{?([A-Za-z0-9]+)\}?/g, (_match, variable, subscript) => `${variable}${toSubscript(subscript)}`)
    .replace(/([A-Za-z0-9}_])([A-Z]\u0307)/g, "$1 $2");
}

function toSubscript(text) {
  const subscripts = {
    0: "₀",
    1: "₁",
    2: "₂",
    3: "₃",
    4: "₄",
    5: "₅",
    6: "₆",
    7: "₇",
    8: "₈",
    9: "₉",
    a: "ₐ",
    e: "ₑ",
    h: "ₕ",
    i: "ᵢ",
    j: "ⱼ",
    k: "ₖ",
    l: "ₗ",
    m: "ₘ",
    n: "ₙ",
    o: "ₒ",
    p: "ₚ",
    r: "ᵣ",
    s: "ₛ",
    t: "ₜ",
    u: "ᵤ",
    v: "ᵥ",
    x: "ₓ",
    "+": "₊",
    "-": "₋"
  };

  return String(text ?? "")
    .split("")
    .map(character => subscripts[character] ?? subscripts[character.toLowerCase()] ?? character)
    .join("");
}

function fromSubscript(text) {
  const normal = {
    "₀": "0",
    "₁": "1",
    "₂": "2",
    "₃": "3",
    "₄": "4",
    "₅": "5",
    "₆": "6",
    "₇": "7",
    "₈": "8",
    "₉": "9",
    "ₐ": "a",
    "ₑ": "e",
    "ₕ": "h",
    "ᵢ": "i",
    "ⱼ": "j",
    "ₖ": "k",
    "ₗ": "l",
    "ₘ": "m",
    "ₙ": "n",
    "ₒ": "o",
    "ₚ": "p",
    "ᵣ": "r",
    "ₛ": "s",
    "ₜ": "t",
    "ᵤ": "u",
    "ᵥ": "v",
    "ₓ": "x",
    "₊": "+",
    "₋": "-"
  };

  return String(text ?? "")
    .split("")
    .map(character => normal[character] ?? character)
    .join("");
}

function containsLaTeX(text) {
  return text.includes("\\") || text.includes("^") || text.includes("_");
}

function escapeHTML(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function handleCardTap() {
  if (state.mode === "past") {
    advancePastStep();
    return;
  }

  toggleAnswer();
}

function toggleAnswer() {
  state.showingAnswer = !state.showingAnswer;
  renderCard();
}

function handleMove(offset) {
  if (state.mode === "past") {
    movePastQuestion(offset);
    return;
  }

  moveCard(offset);
}

function goToNextCard() {
  moveCard(1);
}

function moveCard(offset) {
  if (state.favoriteOnly) {
    const currentCard = state.cards[state.currentIndex];
    const currentKey = currentCard ? favoriteCardKey(currentCard) : null;
    const previousIndex = state.currentIndex;
    const eligibleByKey = new Map(getEligibleCards().map(card => [favoriteCardKey(card), card]));
    const refreshedCards = [];

    state.cards.forEach(card => {
      const key = favoriteCardKey(card);
      if (eligibleByKey.has(key)) {
        refreshedCards.push(eligibleByKey.get(key));
        eligibleByKey.delete(key);
      }
    });
    refreshedCards.push(...eligibleByKey.values());
    state.cards = refreshedCards;

    if (state.cards.length === 0) {
      showFavoriteEmpty();
      return;
    }

    const refreshedIndex = state.cards.findIndex(card => favoriteCardKey(card) === currentKey);

    if (refreshedIndex < 0) {
      state.currentIndex = offset > 0
        ? Math.min(previousIndex, state.cards.length - 1)
        : Math.max(Math.min(previousIndex - 1, state.cards.length - 1), 0);
      state.showingAnswer = false;
      renderCard();
      return;
    }

    state.currentIndex = refreshedIndex;
  }

  if (state.currentIndex === state.cards.length - 1 && offset > 0) {
    state.currentIndex = 0;
  } else {
    state.currentIndex = Math.min(Math.max(state.currentIndex + offset, 0), state.cards.length - 1);
  }

  state.showingAnswer = false;
  renderCard();
}

function advancePastStep() {
  const question = currentPastQuestions()[state.pastIndex];

  if (question.questionType === "fill_blank" && blankKeysInQuestionOrder(question).length > 0) {
    revealNextBlank();
    return;
  }

  if (waitsForAnswerTap(question) && !state.pastTabsRevealed) {
    state.pastTabsRevealed = true;
    renderPastQuestion();
    return;
  }

  state.pastStep = (state.pastStep + 1) % pastTabsFor(question).length;
  renderPastQuestion();
}

function movePastQuestion(offset) {
  const questions = currentPastQuestions();

  if (state.pastIndex === questions.length - 1 && offset > 0) {
    state.pastIndex = 0;
  } else {
    state.pastIndex = Math.min(Math.max(state.pastIndex + offset, 0), questions.length - 1);
  }

  state.pastStep = 0;
  state.pastTabsRevealed = false;
  resetProgressiveBlankState();
  renderPastQuestion();
}

function shuffleCards() {
  if (state.favoriteOnly) {
    state.cards = getEligibleCards();

    if (state.cards.length === 0) {
      showFavoriteEmpty();
      return;
    }
  }

  for (let index = state.cards.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [state.cards[index], state.cards[swapIndex]] = [state.cards[swapIndex], state.cards[index]];
  }

  state.currentIndex = 0;
  state.showingAnswer = false;
  renderCard();
}

function handleBack() {
  if (state.mode === "essay") {
    showModeSelection();
    return;
  }
  if (state.mode === "formula" && state.selectedCategory) {
    showCategories();
    return;
  }

  if (state.mode === "past" && state.selectedPastFilter) {
    state.selectedPastFilter = null;
    state.visiblePastQuestions = [];
    renderPastFilters();
    return;
  }

  if (state.mode === "past" && state.pastBrowseMode) {
    renderPastBrowse();
    return;
  }

  showModeSelection();
}

function currentPastQuestions() {
  return state.selectedPastFilter ? state.visiblePastQuestions : state.pastQuestions;
}

function showCategories() {
  state.formulaView = "card";
  state.selectedCategory = null;
  state.cards = [];
  state.currentIndex = 0;
  state.showingAnswer = false;
  renderCategories();
}

function disableFavoriteOnlyFromEmpty() {
  state.favoriteOnly = false;
  updateFavoriteOnlyControls();

  if (state.selectedCategory) {
    selectCategory(state.selectedCategory);
  } else {
    showCategories();
  }
}

function showFavoriteEmpty() {
  showEmpty("この条件に該当するお気に入り問題はありません。");
  elements.emptyTitle.textContent = "お気に入りがありません";
  elements.favoriteEmptyActions.classList.remove("hidden");
  elements.backToCategories.classList.remove("hidden");
}

function showExplanation() {
  const card = state.cards[state.currentIndex];
  state.explanationTransitionInProgress = false;
  elements.nextFromExplanation.disabled = false;
  elements.explanationContent.textContent = card.explanation ?? "";
  elements.explanationDialog.showModal();
}

function closeExplanationDialog(event) {
  event?.preventDefault();
  event?.stopPropagation();

  if (elements.explanationDialog.open) {
    elements.explanationDialog.close();
  }
}

function handleNextFromExplanation(event) {
  event.preventDefault();
  event.stopPropagation();

  if (state.explanationTransitionInProgress) {
    return;
  }

  state.explanationTransitionInProgress = true;
  elements.nextFromExplanation.disabled = true;
  closeExplanationDialog();
  goToNextCard();

  queueMicrotask(() => {
    state.explanationTransitionInProgress = false;
    elements.nextFromExplanation.disabled = false;
  });
}

function showEmpty(message) {
  hideFormulaListInterface();
  elements.emptyTitle.textContent = "カードがありません";
  elements.emptyMessage.textContent = message;
  elements.favoriteEmptyActions.classList.add("hidden");
  elements.favoriteButton.classList.add("hidden");
  elements.favoriteButton.disabled = true;
  elements.shuffleButton.disabled = true;
  hideDebugMeta();
  elements.modeView.classList.add("hidden");
  elements.categoryView.classList.add("hidden");
  elements.pastBrowseView.classList.add("hidden");
  elements.pastFilterView.classList.add("hidden");
  elements.studyView.classList.add("hidden");
  elements.pastStudyView.classList.add("hidden");
  elements.printReviewView.classList.add("hidden");
  elements.emptyView.classList.remove("hidden");
}
