function initIframeEditor() {
    let _init = window.CE_INITIAL_FIELDS;
    let fields = _init && typeof _init === "object" && !Array.isArray(_init) ? _init : {};

    const send = (type, payload = {}) => window.parent.postMessage({ source: "ce-editor", type, payload }, window.location.origin);

    let _isSyncing = false;

    const syncRelativeFields = () => {
        if (_isSyncing) return;
        _isSyncing = true;

        try {
            const relative = {};
            document.querySelectorAll("[data-ce-field][data-ce-relative-field]").forEach((el) => {
                if (el.closest("[data-ce-repeater]")) return;
                const key = el.dataset.ceField;
                const type = ceFieldType(el);
                if (!type || !key) return;
                if (type === "image") {
                    relative[key] = { value: el.src || el.dataset.ceDefault || "" };
                } else if (type === "link" || type === "link_file") {
                    relative[key] = { value: { text: el.textContent.trim(), href: el.dataset.ceHref || "", target: el.dataset.ceTarget || "" } };
                } else {
                    relative[key] = { value: el.textContent.trim() || el.dataset.ceDefault || "" };
                }
            });

            document.querySelectorAll("[data-ce-repeater]").forEach((container) => {
                if (container.closest("[data-ce-relative]")) return;
                if (container.closest("[data-ce-repeater-template]")) return;
                const hasRelative = container.querySelector("[data-ce-relative-field]");
                if (!hasRelative) return;
                const key = ceRepeaterKey(container);
                if (!fields[key]) return;

                const items = (fields[key].items || []).map((snap) => {
                    const updated = { ...snap };
                    const tmpl = container.querySelector(":scope > [data-ce-repeater-template]");
                    if (tmpl) {
                        tmpl.querySelectorAll("[data-ce-repeater]").forEach((nested) => {
                            const nk = ceRepeaterKey(nested);
                            if (fields[nk]) updated[nk] = fields[nk];
                        });
                    }
                    return updated;
                });
                relative[key] = { ...fields[key], items };
            });

            if (Object.keys(relative).length > 0) fields._relative = relative;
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
                document.documentElement.style.height = "auto";
                document.body.style.height = "auto";
                send("resize", { height: document.body.scrollHeight });
            };
            let resizeTimer = null;
            const debouncedResize = () => {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(sendResize, 50);
            };
            sendResize();
            new ResizeObserver(debouncedResize).observe(document.body);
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
            document.querySelectorAll("[data-ce-repeater]").forEach((container) => {
                if (container.closest("[data-ce-relative]")) return;
                fields[ceRepeaterKey(container)] = { items: ceRItems(container).map(ceSnapshotItem) };
            });
            syncRelativeFields();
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
            if (el) el._ceRenderForm?.(shortcode, cfFormId);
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
