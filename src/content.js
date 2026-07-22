/*
 * D2Market — читаемые описания
 *
 * market.dota2.net печатает описание предмета одним слипшимся абзацем:
 * значение и тип каждого гнезда идут подряд без разделителей
 * ("Побед: 12РунаTrail of Burning Doom...").
 *
 * В оригинальных данных Steam каждое гнездо — это пара [значение][тип].
 * Мы восстанавливаем структуру, опираясь на КОНЕЧНЫЙ набор названий типов
 * гнёзд (словарь ниже), и рисуем аккуратный столбик с иконками рун.
 *
 * Никаких запросов к Steam или куда-либо ещё — работаем только с текстом,
 * который уже есть на странице.
 */
(() => {
  "use strict";

  if (window.__d2mLoaded) return;
  window.__d2mLoaded = true;

  const ICON = (name) => chrome.runtime.getURL("runes/" + name);

  // Метаданные типа гнезда: иконка (из файлов Dota 2) + акцентный цвет семейства.
  // Цвета подобраны под светлый фон сайта (насыщенные, читаемые на белом).
  const TYPES = {
    inscribed: { icon: "rune_inscribed.png", accent: "#C6791A" }, // счётчик "Побед / Применений"
    ethereal:  { icon: "rune_ethereal.png",  accent: "#7A4FBE" }, // потусторонний самоцвет
    kinetic:   { icon: "rune_kinetic.png",   accent: "#1B84C4" }, // кинетический самоцвет
    prismatic: { icon: "rune_prismatic.png", accent: "#B8892F" }, // призматический (цвет)
    unusual:   { icon: "rune_unusual.png",   accent: "#9B45C9" }, // самоцвет необычного эффекта
    autograph: { icon: "rune_autograph.png", accent: "#2E77C4" }, // автограф
    spectator: { icon: "rune_empty.png",     accent: "#4E9A3E" }, // зрительский (запасная иконка)
    spirit:    { icon: "rune_ethereal.png",  accent: "#1F9684" }, // самоцвет-дух (запасная иконка)
    empty:     { icon: "rune_empty.png",     accent: "#9AA0AC" }, // пустое / общее гнездо
  };

  // Словарь названий типов гнёзд. Ключ — ровно та строка, что печатает сайт.
  // Собран из econ-локализации Dota 2 (RU и EN). Легко расширяется: добавьте
  // строку в exact (точное совпадение) или в prefix (совпадение по началу).
  const DICT = {
    ru: {
      exact: {
        "Руна": "inscribed",
        "Потусторонний самоцвет": "ethereal",
        "Кинетический самоцвет": "kinetic",
        "Призматический самоцвет": "prismatic",
        "Самоцвет необычного эффекта": "unusual",
        "Самоцвет-дух": "spirit",
        "Зрительский самоцвет": "spectator",
        "Общий": "empty",
      },
      // Автограф: тип оформлен как "<турнир>: автографическая руна" (в конце,
      // строчными), значение — "Автограф <турнир> от <игрок>". Разбирается
      // отдельно в extractAutograph, т.к. подпись меняется от предмета к предмету.
      autograph: { anchorWord: "автографическая руна", leadWord: "Автограф", sepWord: "от", name: "Автографическая руна" },
      emptyValue: ["Пустое гнездо"],
      emptyWord: "Пусто",
    },
    en: {
      exact: {
        "Inscribed Gem": "inscribed",
        "Ethereal Gem": "ethereal",
        "Kinetic Gem": "kinetic",
        "Prismatic Gem": "prismatic",
        "Unusual Effect Gem": "unusual",
        "Spirit Gem": "spirit",
        "Spectator": "spectator",
        "General": "empty",
      },
      autograph: { anchorWord: "autograph rune", leadWord: "Autograph", sepWord: "by", name: "Autograph Rune" },
      emptyValue: ["Empty Socket"],
      emptyWord: "Empty",
    },
  };

  // Именованные руны Steam не переводит: на любом маркете они приходят
  // по-английски ("Rune of the Foreseer's Contract", "Rune of Wolf Training").
  // Это тип гнезда (семейство inscribed), стоящий между значениями.
  // Название — "Rune of" + слова через ПРОБЕЛ, где каждое слово = заглавная +
  // строчные (шаблон [A-Za-z][a-z0-9'’.-]*). Так совпадение обрывается на месте
  // склейки со следующей меткой: и на кириллице ("ContractУбийств"), и на
  // англомаркете, где метка тоже слипается camelCase'ом ("TrainingFreezing").
  // Sticky-флаг привязывает поиск ровно к текущей позиции разбора.
  const NAMED_RUNE_RE = /Rune of [A-Za-z][a-z0-9'’.\-]*(?: [A-Za-z][a-z0-9'’.\-]*)*/y;

  /*
   * Значение гнезда иногда слипается из нескольких строк Steam: заголовок
   * (имя команды/создателя) и подряд идущие счётчики "Метка: число"
   * ("Dota CinemaGames Watched: 0Matches Played: 82"). Разбиваем обратно:
   *   1) после каждого "…: число", если сразу идёт буква — новая метка;
   *   2) на месте склейки строк: строчная/цифра сразу перед заглавной (без
   *      пробела) — граница строк Steam. Работает для обоих языков: "aGames",
   *      "0Matches", "aПросмотрено", "5Rune". Метки из нескольких слов
   *      ("Games Watched") не рвутся — там между словами есть пробел.
   * Одиночное значение ("Assassination Score: 65.5") остаётся одной строкой.
   */
  function splitStatLines(value) {
    return value
      .replace(/(:\s*-?\d[\d.,]*%?)(?=[A-Za-zА-ЯЁа-яё])/g, "$1\n")
      .replace(/([a-zа-яё0-9'’.)\]])(?=[A-ZА-ЯЁ])/g, "$1\n")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function detectLang() {
    const c = document.body && document.body.className || "";
    if (/\blang-en\b/.test(c)) return "en";
    if (/\blang-ru\b/.test(c)) return "ru";
    return document.documentElement.lang === "en" ? "en" : "ru";
  }

  /*
   * Гнездо автографа — общий разбор. Форматов много, но у всех тип
   * заканчивается словами "автографическая руна" / "autograph rune".
   * Встречаются как минимум:
   *   1) "Автограф <турнир> от <игрок>" + "<турнир>: автографическая руна"
   *   2) "Подпись: <игрок>"            + "Автографическая руна"
   * Значение — всё до типа; если турнир продублирован в подписи, убираем дубль.
   * Принимает хвост описания (после разобранных гнёзд); null, если это не автограф.
   */
  function autographTail(tail, lang) {
    const a = DICT[lang].autograph;
    if (!a) return null;
    const esc = a.anchorWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const anchorRe = new RegExp(esc + "\\s*$", "i");
    if (!anchorRe.test(tail)) return null;

    let value = tail.replace(anchorRe, "").trim(); // убрать хвостовой тип

    // Формат с турниром: "Автограф <T> от <игрок>...<T>: <тип>" — срезать дубль турнира.
    const lead = a.leadWord + " ";
    if (tail.startsWith(lead)) {
      const sepIdx = tail.indexOf(" " + a.sepWord + " ", lead.length);
      if (sepIdx > lead.length) {
        const tour = tail.slice(lead.length, sepIdx).trim();
        const dup = tour ? tail.lastIndexOf(tour) : -1;
        if (dup > sepIdx) value = tail.slice(0, dup).trim();
      }
    }
    value = value.replace(/[\s:]+$/, "").trim(); // подчистить хвостовое двоеточие
    return { value: value || a.name, label: a.name };
  }

  /*
   * Разбор слипшегося описания в массив гнёзд.
   * Строка строится как [значение1][тип1][значение2][тип2]...
   * Идём слева направо, находим ближайшее известное название типа —
   * всё, что перед ним, это значение предыдущего гнезда. Автограф (если есть)
   * стоит в конце и опознаётся по завершающему слову "…руна".
   *
   * Возвращает { rows, matched } или null, если ни одного типа не нашли
   * (тогда описание не трогаем — это не гнёзда).
   */
  function parseBlob(text, lang) {
    const d = DICT[lang];
    const labels = Object.keys(d.exact).sort((a, b) => b.length - a.length);
    const rows = [];
    let matched = 0;
    let i = 0;
    let valStart = 0;

    const pushRow = (value, label, type) => {
      value = value.trim();
      const isEmpty = d.emptyValue.some((e) => value === e);
      const val = isEmpty ? d.emptyWord : value;
      rows.push({
        value: val,
        lines: isEmpty ? [val] : splitStatLines(val),
        label,
        type: isEmpty && type === "empty" ? "empty" : type,
        empty: isEmpty,
      });
    };

    while (i < text.length) {
      let hit = null;
      for (const lab of labels) {
        if (text.startsWith(lab, i)) { hit = { label: lab, type: d.exact[lab], len: lab.length }; break; }
      }
      // Именованная руна ("Rune of …") — тоже тип гнезда, ищем её на позиции i.
      if (!hit) {
        NAMED_RUNE_RE.lastIndex = i;
        const m = NAMED_RUNE_RE.exec(text);
        if (m && m.index === i) hit = { label: m[0].trim(), type: "inscribed", len: m[0].length };
      }
      // Тип засчитываем только если перед ним есть непустое значение —
      // так мы не ловим ложные совпадения внутри значения.
      if (hit && text.slice(valStart, i).trim()) {
        pushRow(text.slice(valStart, i), hit.label, hit.type);
        matched++;
        i += hit.len;
        valStart = i;
      } else {
        i++;
      }
    }

    // Хвост: либо автограф (кончается на "…руна"), либо прочий текст описания.
    const tail = text.slice(valStart).trim();
    if (tail) {
      const ag = autographTail(tail, lang);
      if (ag) {
        rows.push({ value: ag.value, lines: [ag.value], label: ag.label, type: "autograph", empty: false });
        matched++;
      } else {
        rows.push({ value: tail, lines: [tail], label: null, type: "text", empty: false });
      }
    }

    if (!matched) return null;
    return { rows, matched };
  }

  function el(tag, cls, parent) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.appendChild(n);
    return n;
  }

  function buildBlock(rows) {
    const wrap = el("div", "d2m-sockets");
    wrap.setAttribute("role", "list");

    const socketRows = rows.filter((r) => r.type !== "text");
    const head = el("div", "d2m-head", wrap);
    // Подпись блока — по языку браузера (chrome.i18n: ru для RU, иначе en).
    el("span", "d2m-eyebrow", head).textContent = chrome.i18n.getMessage("sockets");
    el("span", "d2m-count", head).textContent = String(socketRows.length);
    el("span", "d2m-rule", head);

    for (const r of rows) {
      if (r.type === "text") {
        const line = el("div", "d2m-note", wrap);
        line.textContent = r.value;
        continue;
      }
      const meta = TYPES[r.type] || TYPES.empty;
      const row = el("div", "d2m-socket" + (r.empty ? " d2m-empty" : ""), wrap);
      row.setAttribute("role", "listitem");
      row.style.setProperty("--accent", meta.accent);

      const frame = el("div", "d2m-frame", row);
      const img = el("img", "d2m-glyph", frame);
      img.src = ICON(meta.icon);
      img.alt = "";
      img.loading = "lazy";

      const text = el("div", "d2m-text", row);
      const lines = r.lines && r.lines.length ? r.lines : [r.value];
      lines.forEach((ln, idx) => {
        el("div", idx === 0 ? "d2m-value" : "d2m-value d2m-sub", text).textContent = ln;
      });
      if (r.label) el("div", "d2m-label", text).textContent = r.label;
    }

    return wrap;
  }

  // --- применение / откат -------------------------------------------------

  let original = null; // ссылка на исходный <p>
  let injected = null; // наш блок

  // Годится ли разбор как настоящий блок гнёзд (а не абзац описания,
  // где случайно попалось слово-тип). Блок гнёзд заканчивается ТИПОМ,
  // а не свободным текстом, и значения в нём короткие.
  function isSocketParse(parsed) {
    if (!parsed) return false;
    const sockets = parsed.rows.filter((r) => r.type !== "text");
    if (!sockets.length) return false;
    if (parsed.rows.some((r) => r.type === "text")) return false; // есть текстовый хвост — это описание
    // значение размером с лор — не гнездо (у автографа подпись длиннее, его не проверяем).
    // Проверяем длину каждой строки по отдельности: у гнезда с несколькими
    // счётчиками они короткие, даже если слипшийся текст суммарно длинный.
    if (sockets.some((r) => r.type !== "autograph" && (r.lines || [r.value]).some((l) => l.length > 80))) return false;
    return true;
  }

  // Язык ОПИСАНИЯ не всегда совпадает с языком интерфейса: на RU-маркете
  // попадаются предметы с английским описанием ("Empty SocketGeneral...").
  // Поэтому пробуем оба словаря и берём тот, что реально разобрался.
  function parseBoth(text) {
    const ui = detectLang();
    const order = ui === "en" ? ["en", "ru"] : ["ru", "en"];
    for (const lang of order) {
      const parsed = parseBlob(text, lang);
      if (isSocketParse(parsed)) return { parsed, uiLang: ui };
    }
    return null;
  }

  // У предмета с сетом/лором описание — это много <p>: название набора,
  // ссылки на предметы, лор, "(Нельзя удалить)" и — отдельным абзацем —
  // слипшийся блок гнёзд. Находим именно тот <p>, что разбирается в гнёзда.
  //
  // Вёрстка отличается по языкам: на RU все абзацы лежат ВНУТРИ #descr, а на EN
  // #descr (класс expansible) держит только свёрнутую превьюшку ("Styles: …"),
  // а остальные абзацы, включая блок гнёзд, — это СИБЛИНГИ #descr в общей
  // колонке .item-page-right. Поэтому ищем по всей правой колонке.
  function findSocketParagraph() {
    const descr = document.getElementById("descr");
    const root = document.querySelector(".item-page-right") || descr;
    if (!root) return null;
    for (const p of root.querySelectorAll("p")) {
      if (p.childElementCount > 0) continue; // абзацы со ссылками/разметкой пропускаем
      const text = p.textContent.trim();
      if (!text) continue;
      const got = parseBoth(text);
      if (got) return { descr, p, parsed: got.parsed, uiLang: got.uiLang };
    }
    return null;
  }

  function apply() {
    if (injected) return;
    const found = findSocketParagraph();
    if (!found) return;
    const { descr, p, parsed } = found;

    original = p;
    injected = buildBlock(parsed.rows);
    p.style.display = "none";
    // Вставляем перед абзацем гнёзд в его РЕАЛЬНОГО родителя — так работает
    // и когда <p> внутри #descr (RU), и когда он сиблинг #descr (EN).
    p.parentNode.insertBefore(injected, p);
    if (descr) descr.classList.add("d2m-on"); // снять клип высоты, если <p> внутри #descr
  }

  function revert() {
    if (injected && injected.parentNode) injected.parentNode.removeChild(injected);
    if (original) original.style.display = "";
    const descr = document.getElementById("descr");
    if (descr) descr.classList.remove("d2m-on");
    injected = null;
  }

  // --- запуск -------------------------------------------------------------

  function isItemPage() {
    return /\/item\/\d+-\d+-/.test(location.pathname);
  }

  function init() {
    if (!isItemPage()) return;
    chrome.storage.sync.get({ enabled: true }, (s) => {
      if (s.enabled) apply();
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes.enabled) return;
    if (changes.enabled.newValue) apply();
    else revert();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
