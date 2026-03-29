const ceFieldType = (el) => {
    if (el.hasAttribute("data-ce-ignore")) return null;
    if (el.tagName === "IMG") return "image";
    if (el.tagName === "A" && el.dataset.ceFieldType === "link_file") return "link_file";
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
    } else if (type === "link" || type === "link_file") {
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
        resizeObs.observe(el);
    });

    document.addEventListener("mouseover", (e) => {
        const el = e.target.closest("[data-ce-field]") ?? e.target.closest("[data-ce-repeater-template]");
        if (!el) return;
        hoveredField = el;
        positionEl(fieldHover, el);
    });

    document.addEventListener("mouseout", (e) => {
        const el = e.target.closest("[data-ce-field]") ?? e.target.closest("[data-ce-repeater-template]");
        if (!el) return;
        hoveredField = null;
        fieldHover.style.display = "none";
    });

    document.addEventListener("mousedown", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el) {
            focusedField = null;
            fieldFocus.style.display = "none";
        }
    });

    document.addEventListener("focusin", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el) return;
        focusedField = el;
        positionEl(fieldFocus, el);
    });

    document.addEventListener("focusout", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el) return;
        if (!el.contains(e.relatedTarget)) {
            focusedField = null;
            fieldFocus.style.display = "none";
        }
    });

    document.addEventListener("input", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el || !focusedField) return;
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

        const current = fields[key] ?? {};
        if (current.animate === undefined) current.animate = true;

        ceApplySectionSettings(el, current);

        if (getComputedStyle(el).position === "static") {
            el.style.position = "relative";
        }

        const btn = document.createElement("button");
        btn.className = "ce-section-btn";
        btn.innerHTML = svgGear;
        btn.title = "Настройки секции";
        btn.type = "button";
        el.appendChild(btn);

        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            send("open-section-modal", {
                sectionId,
                current: fields[key] ?? current,
            });
        });
    });
}
