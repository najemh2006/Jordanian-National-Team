document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const pitch = $("#pitch");
    const bench = $("#bench");
    const emptyEl = $("#empty");
    const searchEl = $("#search");
    const dialog = $("#dialog");
    const langBtn = $("#langBtn");
    const navbar = $(".navbar");
    const searchBox = $("#searchBox");
    const searchClose = $("#searchClose");

    if (!pitch || typeof SQUAD === "undefined" || typeof STAFF === "undefined" || !Array.isArray(SQUAD) || !Array.isArray(STAFF)) {
        console.error("تعذّر تحميل بيانات اللاعبين أو عناصر الصفحة.");
        return;
    }

    const formations = typeof FORMATIONS !== "undefined" ? FORMATIONS : {};
    const englishPlayers = typeof EN !== "undefined" ? EN : {};

    const translations = {
        ar: {
            searchLabel: "ابحث عن لاعب أو مدرب",
            ph: "ابحث عن لاعب أو مدرب...",
            langAria: "التبديل إلى الإنجليزية",
            pitchLabel: "تشكيل المنتخب",
            staff: "أبرز المدربين",
            bench: "دكة البدلاء",
            hint: "اضغط على أي لاعب في الملعب أو الدكة لعرض تفاصيله",
            empty: "لا يوجد لاعب أو مدرب مطابق. جرّب اسماً آخر.",
            details: "التفاصيل",
            position: "المركز",
            club: "النادي",
            age: "العمر",
            nationality: "الجنسية",
            period: "فترة التدريب",
            captain: "قائد المنتخب",
            close: "إغلاق",
            year: "سنة",
            rip: "رحمه الله",
            lifespan: "عاش بين عامَي",
        },
        en: {
            searchLabel: "Search for a player or coach",
            ph: "Search players or coaches...",
            langAria: "Switch to Arabic",
            pitchLabel: "Jordan national team formation",
            staff: "Coaching Staff",
            bench: "Substitutes",
            hint: "Select a player on the pitch or bench to view details",
            empty: "No matching player or coach. Try another name.",
            details: "Details",
            position: "Position",
            club: "Club",
            age: "Age",
            nationality: "Nationality",
            period: "Coaching period",
            captain: "Team Captain",
            close: "Close",
            year: "years",
            rip: "Deceased",
            lifespan: "He lived between the years",
        }
    };

    let language = "ar";
    let currentFormation = "4-3-3";
    let closing = false;
    let searchQuery = "";
    let lineup = [];

    /* ---------- أدوات مساعدة ---------- */
    const t = key => translations[language][key] || key;

    const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));

    const norm = value => String(value)
        .normalize("NFD").replace(/[\u0300-\u036f\u064B-\u065F\u0670\u0640]/g, "")
        .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();

    const age = iso => {
        if (!iso) return "—";
        const [y, mo, d] = iso.split("-").map(Number);
        const now = new Date();
        let result = now.getFullYear() - y;
        if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) result--;
        return result;
    };

    const lifeInfo = person => {
        if (!person.died) {
            const years = age(person.born);
            return {
                cardText: `<b class="num" data-to="${years}">${years}</b> ${t("year")}`,
                modalRow: `<div><dt>${t("age")}</dt><dd>${years} ${t("year")}</dd></div>`
            };
        }
        const bYear = person.born ? person.born.split("-")[0] : "";
        const dYear = typeof person.died === "string" ? person.died.split("-")[0] : "";
        const range = bYear && dYear ? `${bYear} - ${dYear}` : "";

        return {
            cardText: language === "ar" ? t("rip") : (range || t("rip")),
            modalRow: range
                ? `<div><dt>${t("lifespan")}</dt><dd dir="ltr">${range}</dd></div>`
                : ""
        };
    };

    /* ---------- النصوص حسب اللغة ---------- */
    const FIELD = { name: 0, pos: 1, club: 2 };

    const playerText = (player, field) => language === "ar"
        ? player[field] || ""
        : englishPlayers[player.img]?.[FIELD[field]] ?? player[field] ?? "";

    const staffText = (member, field) => {
        if (language === "en" && member.en?.[field]) return member.en[field];
        return member[field] || "";
    };

    /* ---------- التشكيلة ---------- */
    const currentFormationData = () => formations[currentFormation] || formations["4-3-3"];
    const currentCoords = () => currentFormationData().coords;

    const buildLineup = () => {
        lineup = currentFormationData().players.map(img => {
            const index = SQUAD.findIndex(player => player.img === img);
            if (index === -1) console.warn("لاعب غير موجود في SQUAD:", img);
            return index;
        });
    };

    const positionMarkup = (slot, playerIndex, coords) => {
        const player = SQUAD[playerIndex];
        if (!player) return "";
        const xy = coords[slot] || [50, 50];
        const name = playerText(player, "name");
        return `
            <button type="button" class="pl pin" data-slot="${slot}" data-i="${playerIndex}" data-search="${escapeHTML(name)}"
                style="--x:${xy[0]}%;--y:${xy[1]}%;--d:${slot * 45}ms"
                aria-label="${escapeHTML(`${name}, ${playerText(player, "pos")}`)}">
                <span class="face">
                    <img src="players/${escapeHTML(player.img)}" alt="" width="76" height="76" loading="lazy">
                    ${player.captain ? `<i class="cap" title="${t("captain")}">C</i>` : ""}
                </span>
                <span class="name">${escapeHTML(name)}</span>
            </button>`;
    };

    const benchMarkup = (player, index, order) => {
        const ageValue = age(player.born);
        const name = playerText(player, "name");
        return `
            <button type="button" class="pl sub" data-i="${index}" data-search="${escapeHTML(name)}" style="--k:${order}">
                <img src="players/${escapeHTML(player.img)}" alt="" width="52" height="52" loading="lazy">
                <span><strong>${escapeHTML(name)}</strong>
                <small>${escapeHTML(playerText(player, "pos"))} • <b class="num" data-to="${ageValue}">${ageValue}</b> ${t("year")}</small></span>
            </button>`;
    };

    const renderPitch = (animate = false) => {
        const coords = currentCoords();
        pitch.innerHTML =
            '<span class="center" aria-hidden="true"></span><span class="goal" aria-hidden="true"></span>' +
            lineup.map((playerIndex, slot) => positionMarkup(slot, playerIndex, coords)).join("");

        pitch.classList.add("in");
        if (animate && !reduced) {
            pitch.classList.add("intro");
            setTimeout(() => pitch.classList.remove("intro"), 900);
        }
        applySearch();
    };

    const updatePitch = () => {
        const coords = currentCoords();
        const wanted = new Map();
        lineup.forEach((playerIndex, slot) => { if (playerIndex >= 0) wanted.set(playerIndex, slot); });

        $$(".pin", pitch).forEach(pin => {
            if (wanted.has(Number(pin.dataset.i))) return;
            pin.classList.add("leaving");
            setTimeout(() => pin.remove(), reduced ? 0 : 350);
        });

        wanted.forEach((slot, playerIndex) => {
            const pin = pitch.querySelector(`.pin[data-i="${playerIndex}"]:not(.leaving)`);
            const [x, y] = coords[slot];
            if (pin) {
                pin.dataset.slot = slot;
                pin.style.setProperty("--x", `${x}%`);
                pin.style.setProperty("--y", `${y}%`);
            } else {
                pitch.insertAdjacentHTML("beforeend", positionMarkup(slot, playerIndex, coords));
                const created = pitch.lastElementChild;
                created.classList.add("pop");
                created.addEventListener("animationend", () => created.classList.remove("pop"), { once: true });
            }
        });
        applySearch();
    };

    const renderBench = () => {
        const starters = new Set(lineup.filter(index => index >= 0));
        bench.innerHTML = SQUAD
            .map((player, index) => ({ player, index }))
            .filter(({ index }) => !starters.has(index))
            .sort((a, b) => playerText(a.player, "name").localeCompare(playerText(b.player, "name"), language))
            .map(({ player, index }, order) => benchMarkup(player, index, order))
            .join("");
        applySearch();
    };

    const renderStaff = () => {
        $("#staff").innerHTML = STAFF
            .map((member, index) => ({ member, index }))
            .sort((a, b) => staffText(a.member, "name").localeCompare(staffText(b.member, "name"), language))
            .map(({ member, index }, order) => {
                const name = staffText(member, "name");
                return `
            <button type="button" class="pl sub staff-item" data-staff="${index}" data-search="${escapeHTML(name)}" style="--k:${order}">
                <img src="${escapeHTML(member.img)}" alt="" width="52" height="52" loading="lazy">
                <span><strong>${escapeHTML(name)}</strong>
                <small>${escapeHTML(staffText(member, "tag"))} • ${lifeInfo(member).cardText}</small></span>
            </button>`;
            }).join("");
        applySearch();
    };

    /* ---------- البحث: أسماء اللاعبين والمدربين فقط ---------- */
    function applySearch() {
        let found = 0;
        $$(".pl").forEach(element => {
            const matches = !searchQuery || norm(element.dataset.search || "").includes(searchQuery);
            element.classList.toggle("dim", !matches);
            element.classList.toggle("match", Boolean(searchQuery) && matches);
            if (matches) found++;
        });
        emptyEl.hidden = found > 0;
    }

    const updateStaticLanguage = () => {
        document.documentElement.lang = language;
        document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
        $$("[data-i18n]").forEach(el => {
            const key = el.dataset.i18n;
            if (translations[language][key]) el.textContent = t(key);
        });
        $$("[data-i18n-ph]").forEach(el => el.placeholder = t(el.dataset.i18nPh));
        $$("[data-i18n-aria]").forEach(el => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
        langBtn.textContent = language === "ar" ? "EN" : "ع";
        document.title = language === "ar" ? "النشامى - المنتخب الأردني" : "Al-Nashama - Jordan National Team";

        $$(".pin", pitch).forEach(pin => {
            const player = SQUAD[Number(pin.dataset.i)];
            if (!player) return;
            const name = playerText(player, "name");
            pin.dataset.search = name;
            pin.setAttribute("aria-label", `${name}, ${playerText(player, "pos")}`);
            pin.querySelector(".name").textContent = name;
        });

        renderBench();
        renderStaff();
    };

    /* ---------- نافذة التفاصيل ---------- */
    const openPlayer = player => {
        $("#dialogBody").innerHTML = `
            <img src="players/${escapeHTML(player.img)}" alt="${escapeHTML(playerText(player, "name"))}">
            <div class="d-info">
                <h3>${escapeHTML(playerText(player, "name"))}</h3>
                ${player.captain ? `<span class="badge">${t("captain")}</span>` : ""}
                <dl>
                    <div><dt>${t("position")}</dt><dd>${escapeHTML(playerText(player, "pos"))}</dd></div>
                    <div><dt>${t("club")}</dt><dd>${escapeHTML(playerText(player, "club"))}</dd></div>
                    <div><dt>${t("age")}</dt><dd><b class="num">${age(player.born)}</b> ${t("year")}</dd></div>
                </dl>
            </div>`;
        dialog.showModal();
    };

    const openStaff = member => {
        $("#dialogBody").innerHTML = `
            <img src="${escapeHTML(member.img)}" alt="${escapeHTML(staffText(member, "name"))}">
            <div class="d-info">
                <h3>${escapeHTML(staffText(member, "name"))}</h3>
                <dl>
                    <div><dt>${t("nationality")}</dt><dd>${escapeHTML(staffText(member, "nation"))}</dd></div>
                    ${lifeInfo(member).modalRow}
                    <div><dt>${t("period")}</dt><dd>${escapeHTML(staffText(member, "period"))}</dd></div>
                </dl>
                ${staffText(member, "quote") ? `<blockquote class="d-quote">“${escapeHTML(staffText(member, "quote"))}”</blockquote>` : ""}
            </div>`;
        dialog.showModal();
    };

    const closeModal = () => {
        if (!dialog.open || closing) return;
        closing = true;
        dialog.classList.add("closing");
        setTimeout(() => {
            dialog.classList.remove("closing");
            dialog.close();
            closing = false;
        }, reduced ? 0 : 230);
    };

    /* ---------- البحث في الشريط العلوي ---------- */
    const openSearch = () => {
        navbar.classList.add("search-open");
        searchEl.focus();
    };

    const closeSearch = (clear = true) => {
        if (clear && searchEl.value) {
            searchEl.value = "";
            searchQuery = "";
            applySearch();
        }
        navbar.classList.remove("search-open");
    };

    /* ---------- التشغيل الأولي ---------- */
    buildLineup();
    renderPitch(true);
    renderBench();
    renderStaff();

    /* ---------- الأحداث ---------- */
    // تبديل الخطة
    $$(".seg button").forEach(button => {
        button.addEventListener("click", () => {
            const next = button.dataset.f;
            if (!formations[next] || next === currentFormation) return;
            currentFormation = next;

            const seg = button.closest(".seg");
            seg.style.setProperty("--idx", [...seg.querySelectorAll("button")].indexOf(button));
            $$(".seg button").forEach(item => item.classList.toggle("active", item === button));

            buildLineup();
            updatePitch();
            renderBench();
        });
    });

    pitch.addEventListener("click", event => {
        const pin = event.target.closest(".pin");
        if (pin && pin.dataset.i !== undefined) openPlayer(SQUAD[Number(pin.dataset.i)]);
    });

    searchEl.addEventListener("input", () => {
        searchQuery = norm(searchEl.value.trim());
        applySearch();
    });

    searchEl.addEventListener("keydown", event => {
        if (event.key === "Escape") closeSearch(true);
    });

    searchBox.addEventListener("click", event => {
        if (!event.target.closest("#searchClose")) openSearch();
    });

    searchClose.addEventListener("click", () => closeSearch(true));

    document.addEventListener("click", event => {
        // إغلاق البحث على الجوال عند النقر خارجه وهو فارغ
        if (navbar.classList.contains("search-open") && !navbar.contains(event.target) && !searchEl.value.trim()) {
            closeSearch(false);
        }

        const staffButton = event.target.closest("[data-staff]");
        if (staffButton) {
            openStaff(STAFF[Number(staffButton.dataset.staff)]);
            return;
        }

        const playerButton = event.target.closest("#bench .pl");
        if (playerButton) openPlayer(SQUAD[Number(playerButton.dataset.i)]);
    });

    $(".close", dialog).addEventListener("click", closeModal);
    dialog.addEventListener("click", event => {
        if (event.target === dialog) closeModal();
    });
    dialog.addEventListener("cancel", event => {
        event.preventDefault();
        closeModal();
    });

    langBtn.addEventListener("click", () => {
        language = language === "ar" ? "en" : "ar";
        updateStaticLanguage();
    });
    updateStaticLanguage();

    // تحديث سنة حقوق النشر تلقائياً
    const yearEl = $("#currentYear");
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    window.addEventListener("scroll", () => {
        navbar.classList.toggle("scrolled", window.scrollY > 12);
    }, { passive: true });
});
