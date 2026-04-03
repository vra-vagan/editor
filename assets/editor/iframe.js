function initIframeEditor() {
    let _init = window.CE_INITIAL_FIELDS;
    let fields = _init && typeof _init === "object" && !Array.isArray(_init) ? _init : {};

    const send = (type, payload = {}) => window.parent.postMessage({ source: "ce-editor", type, payload }, window.location.origin);

    let _isSyncing = false;

    const syncRelativeFields = () => {
        if (_isSyncing) return;
        _isSyncing = true;
        try {
            send("field-change", { fields });
        } finally {
            _isSyncing = false;
        }
    };

    const commitField = (el, value) => {
        ceApplyEntryToEl(el, { value, _deleted: false });
        fields[el.dataset.ceField] = { value, _deleted: false };
        syncRelativeFields();
        send("field-change", { fields });
    };

    const commitRepeater = (container) => {
        fields[ceRepeaterKey(container)] = { items: ceRItems(container).map(ceSnapshotItem) };
        syncRelativeFields();
        send("field-change", { fields });
    };

    const syncRepeater = commitRepeater;

    const findRepeaterEl = (rKey, itemIdx, key) => {
        const container = [...document.querySelectorAll("[data-ce-repeater]")].find((c) => ceRepeaterKey(c) === rKey);
        if (!container) return null;
        const item = ceRItems(container).find((el) => el.dataset.ceIdx === itemIdx);
        const el = item?.dataset.ceField === key ? item : item?.querySelector(`[data-ce-field="${key}"]`);
        return { container, el };
    };

    const applyFields = () => {
        document.querySelectorAll("[data-ce-field]").forEach((el) => {
            if (el.closest("[data-ce-repeater]")) return;
            if (!el.dataset.ceDefault) el.dataset.ceDefault = ceGetRawDefault(el);
            ceApplyEntryToEl(el, fields[el.dataset.ceField] ?? fields._relative?.[el.dataset.ceField]);
        });
        ceApplyRepeaters(fields);
    };

    const snapshotAllFields = () => {
        const snapshot = {};

        document.querySelectorAll("[data-ce-field]").forEach((el) => {
            if (el.closest("[data-ce-repeater]")) return;
            if (el.closest("[data-ce-relative]")) return;
            const key = el.dataset.ceField;
            if (!key) return;
            const type = ceFieldType(el);
            if (!type) return;
            let value;
            if (type === "image") {
                value = el.src || el.dataset.ceDefault || "";
            } else if (type === "link" || type === "link_file") {
                const textSource = el.querySelector("*") || el;
                value = { text: textSource.textContent.trim(), href: el.dataset.ceHref || "", target: el.dataset.ceTarget || "" };
            } else {
                value = el.textContent.trim() || el.dataset.ceDefault || "";
            }
            snapshot[key] = { value, _deleted: el.dataset.ceDeleted === "1" };
        });

        document.querySelectorAll("[data-ce-repeater]").forEach((container) => {
            if (container.closest("[data-ce-relative]")) return;
            snapshot[ceRepeaterKey(container)] = { items: ceRItems(container).map(ceSnapshotItem) };
        });

        document.querySelectorAll("[data-ce-relative]").forEach((container) => {
            const relId = container.dataset.ceRelative;
            const items = [];
            container.querySelectorAll("[data-ce-rel-id]").forEach((node) => {
                const id = parseInt(node.dataset.ceRelId);
                if (!isNaN(id)) items.push(id);
            });
            if (!snapshot._relative) snapshot._relative = {};
            snapshot._relative[relId] = { ids: items };
        });

        document.querySelectorAll("[data-ce-form]").forEach((el) => {
            const formId = el.dataset.ceForm;
            const key = "form_" + formId;
            const shortcode = el._ceShortcode || "";
            const form_id = el._ceFormId || 0;
            if (shortcode && form_id) {
                snapshot[key] = { shortcode, form_id };
            }
        });

        document.querySelectorAll("[data-ce-section]").forEach((el) => {
            const sectionId = el.dataset.ceSection;
            const key = "section_" + sectionId;
            snapshot[key] = {
                hidden: el.classList.contains("ce-section--hidden"),
                animate: el.dataset.animate === "true",
                bg: el.style.background || "",
            };
        });

        return snapshot;
    };

    window.addEventListener("message", (e) => {
        if (!e.data || e.data.source !== "ce-parent") return;
        const { type, payload } = e.data;

        if (type === "init") {
            const pf = payload.fields;
            fields = pf && typeof pf === "object" && !Array.isArray(pf) ? pf : {};
            applyFields();
            const fieldHoverApi = ceBindFieldHover();
            ceBindFlatFields(fields, send, syncRelativeFields, fieldHoverApi);
            ceBindRepeaters(fields, send, syncRepeater);
            ceBindRelatives(fields, send, payload.ajaxUrl, payload.nonce);
            ceBindForms(fields, send, payload.ajaxUrl, payload.nonce);
            ceBindSections(fields, send);
            const sendResize = () => {
                const h = document.documentElement.scrollHeight;
                if (sendResize._last === h) return;
                sendResize._last = h;
                send("resize", { height: h });
            };
            let resizeTimer = null;
            const debouncedResize = () => {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(sendResize, 50);
            };
            sendResize();
            new ResizeObserver(debouncedResize).observe(document.documentElement);
            return;
        }

        if (type === "media-selected") {
            const { key, url, repeaterKey: rKey, itemIdx } = payload;
            if (rKey) {
                const { container, el } = findRepeaterEl(rKey, itemIdx, key) ?? {};
                if (!container) return;
                if (el) {
                    el.src = url;
                    delete el.dataset.ceDeleted;
                }
                commitRepeater(container);
            } else {
                const el = document.querySelector(`[data-ce-field="${key}"]`);
                if (el) {
                    el.src = url;
                    delete el.dataset.ceDeleted;
                }
                commitField(el ?? { dataset: { ceField: key } }, url);
            }
            return;
        }

        if (type === "request-sync") {
            const fullSnapshot = snapshotAllFields();
            fields = fullSnapshot;
            send("field-change", { fields });
            send("fields-synced", { fields });
            return;
        }

        if (type === "link-updated") {
            const { key, repeaterKey: rKey, itemIdx, text, href, target } = payload;
            const applyToEl = (el) => {
                const textTarget = el.querySelector("*") || el;
                textTarget.textContent = text || el.dataset.ceDefault || "";
                el.dataset.ceHref = href;
                el.dataset.ceTarget = target;
            };
            if (rKey) {
                const { container, el } = findRepeaterEl(rKey, itemIdx, key) ?? {};
                if (!container) return;
                if (el) applyToEl(el);
                commitRepeater(container);
            } else {
                const el = document.querySelector(`[data-ce-field="${key}"]`);
                if (el) applyToEl(el);
                commitField(el ?? { dataset: { ceField: key } }, { text, href, target });
            }
            return;
        }

        if (type === "link-file-selected") {
            const { key, url, repeaterKey: rKey, itemIdx } = payload;
            const applyToEl = (el) => {
                el.dataset.ceHref = url;
                el.dataset.ceTarget = "_blank";
            };
            if (rKey) {
                const { container, el } = findRepeaterEl(rKey, itemIdx, key) ?? {};
                if (!container) return;
                if (el) applyToEl(el);
                commitRepeater(container);
            } else {
                const el = document.querySelector(`[data-ce-field="${key}"]`);
                if (el) applyToEl(el);
                const text = el?.textContent.trim() || el?.dataset.ceDefault || "";
                commitField(el ?? { dataset: { ceField: key } }, { text, href: url, target: "_blank" });
            }
            return;
        }

        if (type === "link-file-updated") {
            const { key, repeaterKey: rKey, itemIdx, text, href } = payload;
            const applyToEl = (el) => {
                const textTarget = el.querySelector("*") || el;
                textTarget.textContent = text || el.dataset.ceDefault || "";
                el.dataset.ceHref = href;
                el.dataset.ceTarget = "_blank";
            };
            if (rKey) {
                const { container, el } = findRepeaterEl(rKey, itemIdx, key) ?? {};
                if (!container) return;
                if (el) applyToEl(el);
                commitRepeater(container);
            } else {
                const el = document.querySelector(`[data-ce-field="${key}"]`);
                if (el) applyToEl(el);
                commitField(el ?? { dataset: { ceField: key } }, { text, href, target: "_blank" });
            }
            return;
        }

        if (type === "form-updated") {
            const { formId, shortcode, cfFormId } = payload;
            const el = document.querySelector(`[data-ce-form="${formId}"]`);
            if (el) {
                el._ceRenderForm?.(shortcode, cfFormId);
                el._ceShortcode = shortcode;
                el._ceFormId = cfFormId;
            }
            fields["form_" + formId] = { shortcode, form_id: cfFormId };
            send("field-change", { fields });
            return;
        }

        if (type === "relative-prefetched") {
            const { relativeId, ids, data } = payload;
            const container = document.querySelector(`[data-ce-relative="${relativeId}"]`);
            if (!container) return;
            container._ceRenderRelative?.(ids, data);
            return;
        }

        if (type === "relative-updated") {
            const { relativeId, ids } = payload;
            const container = document.querySelector(`[data-ce-relative="${relativeId}"]`);
            if (!container) return;
            container._ceRenderRelative?.(ids);
            return;
        }

        if (type === "section-updated") {
            const { sectionId, settings } = payload;
            fields["section_" + sectionId] = settings;
            const el = document.querySelector(`[data-ce-section="${sectionId}"]`);
            if (el) ceApplySectionSettings(el, settings);
            send("field-change", { fields });
            return;
        }
    });

    send("ready");
}
