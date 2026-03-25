const ceFieldType = (el) => {
    if (el.hasAttribute("data-ce-ignore")) return null;
    if (el.tagName === "IMG") return "image";
    if (el.tagName === "A") return "link";
    return "text";
};

const ceGetRawDefault = (el) => (el.tagName === "IMG" ? el.getAttribute("src") || "" : el.textContent.trim());

const ceParseLinkVal = (val) => {
    if (!val) return null;
    if (typeof val === "object") return val;
    try {
        return JSON.parse(val);
    } catch {
        return null;
    }
};

const ceApplyEntryToEl = (el, entry) => {
    if (!entry) return;
    const type = ceFieldType(el);
    if (!type) return;

    if (entry._deleted) {
        el.dataset.ceDeleted = "1";
        if (type === "text") el.textContent = el.dataset.ceDefault || "";
        return;
    }

    delete el.dataset.ceDeleted;

    if (type === "image") {
        el.src = entry.value || el.dataset.ceDefault || "";
    } else if (type === "link") {
        const p = ceParseLinkVal(entry.value);
        if (p) {
            const textTarget = el.querySelector("*") || el;
            textTarget.textContent = p.text || el.dataset.ceDefault || "";
            el.dataset.ceHref = p.href || "";
            el.dataset.ceTarget = p.target || "";
        }
    } else {
        el.textContent = entry.value || "";
    }
};

function ceBindFieldHover() {
    let _hideFocus = null;
    const fieldHover = document.createElement("div");
    fieldHover.className = "ce-field-hover";
    document.body.appendChild(fieldHover);

    const fieldFocus = document.createElement("div");
    fieldFocus.className = "ce-field-focus";
    document.body.appendChild(fieldFocus);

    let hoveredField = null;
    let focusedField = null;

    const positionEl = (indicator, el) => {
        const r = el.getBoundingClientRect();
        indicator.style.left = r.left + "px";
        indicator.style.top = r.top + "px";
        indicator.style.width = r.width + "px";
        indicator.style.height = r.height + "px";
        indicator.style.display = "block";
    };

    const resizeObs = new ResizeObserver(() => {
        if (hoveredField) positionEl(fieldHover, hoveredField);
        if (focusedField) positionEl(fieldFocus, focusedField);
    });

    document.querySelectorAll("[data-ce-field]").forEach((el) => {
        if (el.closest("ce-relative")) return;
        resizeObs.observe(el);
    });

    document.addEventListener("mouseover", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el || el.closest("ce-relative")) return;
        hoveredField = el;
        positionEl(fieldHover, el);
    });

    document.addEventListener("mouseout", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el || el.closest("ce-relative")) return;
        hoveredField = null;
        fieldHover.style.display = "none";
    });

    document.addEventListener("mousedown", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el || el.closest("ce-relative")) {
            focusedField = null;
            fieldFocus.style.display = "none";
            return;
        }
        focusedField = el;
        positionEl(fieldFocus, el);
    });

    _hideFocus = () => {
        focusedField = null;
        fieldFocus.style.display = "none";
    };

    return { hideFocus: () => _hideFocus?.() };
}

function ceDisableLinks(scope = document) {
    scope.querySelectorAll("a").forEach((a) => {
        if (a.dataset.ceLinkDisabled) return;
        a.removeAttribute("href");
        a.removeAttribute("target");
        a.dataset.ceLinkDisabled = "1";
    });
}

function ceApplySectionSettings(el, settings) {
    if (!settings) return;
    el.classList.toggle("ce-section--hidden", !!settings.hidden);
    el.style.background = settings.bg || "";
}

function ceBindSections(fields, send) {
    const svgGear = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 9a2 2 0 100-4 2 2 0 000 4z" stroke="currentColor" stroke-width="1.4"/><path d="M11.3 5.6l.7-1.2-1.4-1.4-1.2.7a4 4 0 00-.9-.4L8.2 2H5.8l-.3 1.3a4 4 0 00-.9.4L3.4 3 2 4.4l.7 1.2a4 4 0 000 2.8L2 9.6 3.4 11l1.2-.7c.3.2.6.3.9.4l.3 1.3h2.4l.3-1.3c.3-.1.6-.2.9-.4l1.2.7L12 9.6l-.7-1.2a4 4 0 000-2.8z" stroke="currentColor" stroke-width="1.4"/></svg>`;

    document.querySelectorAll("[data-ce-section]").forEach((el) => {
        const sectionId = el.dataset.ceSection;
        const key = "section_" + sectionId;

        ceApplySectionSettings(el, fields[key]);

        const btn = document.createElement("button");
        btn.className = "ce-section-btn";
        btn.innerHTML = svgGear;
        btn.title = "Настройки секции";
        btn.type = "button";
        document.body.appendChild(btn);

        const positionBtn = () => {
            const r = el.getBoundingClientRect();
            btn.style.top = r.top + 8 + "px";
            btn.style.right = window.innerWidth - r.right + 8 + "px";
        };

        const showBtn = () => {
            btn.style.display = "flex";
            positionBtn();
        };
        const hideBtn = () => {
            btn.style.display = "none";
        };

        el.addEventListener("mouseenter", showBtn);
        el.addEventListener("mouseleave", (e) => {
            if (!btn.contains(e.relatedTarget)) hideBtn();
        });
        btn.addEventListener("mouseenter", showBtn);
        btn.addEventListener("mouseleave", (e) => {
            if (!el.contains(e.relatedTarget)) hideBtn();
        });

        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            send("open-section-modal", {
                sectionId,
                current: fields[key] ?? {},
            });
        });

        new ResizeObserver(positionBtn).observe(el);
        window.addEventListener("scroll", positionBtn, { passive: true });
    });
}
