function initIframeEditor() {
    let _init = window.CE_INITIAL_FIELDS;
    let fields = _init && typeof _init === "object" && !Array.isArray(_init) ? _init : {};

    const send = (type, payload = {}) => window.parent.postMessage({ source: "ce-editor", type, payload }, window.location.origin);

    const syncRepeater = (container) => {
        fields[ceRepeaterKey(container)] = { items: ceRItems(container).map(ceSnapshotItem) };
        syncRelativeFields();
        send("field-change", { fields });
    };

    const syncRelativeFields = () => {
        const relative = {};

        document.querySelectorAll("[data-ce-field][data-ce-relative-field]").forEach((el) => {
            if (el.closest("ce-repeater")) return;
            const key = el.dataset.ceField;
            const type = ceFieldType(el);
            if (!type || !key) return;
            if (type === "image") {
                relative[key] = { value: el.src || el.dataset.ceDefault || "" };
            } else if (type === "link") {
                relative[key] = { value: { text: el.textContent.trim(), href: el.dataset.ceHref || "", target: el.dataset.ceTarget || "" } };
            } else {
                relative[key] = { value: el.textContent.trim() || el.dataset.ceDefault || "" };
            }
        });

        document.querySelectorAll("ce-repeater").forEach((container) => {
            if (container.closest("ce-relative")) return;
            const hasRelative = container.querySelector("[data-ce-relative-field]");
            if (!hasRelative) return;
            const key = ceRepeaterKey(container);
            if (fields[key]) relative[key] = fields[key];
        });

        if (Object.keys(relative).length > 0) fields._relative = relative;
    };

    const applyFields = () => {
        document.querySelectorAll("[data-ce-field]").forEach((el) => {
            if (el.closest("ce-repeater")) return;
            if (!el.dataset.ceDefault) el.dataset.ceDefault = ceGetRawDefault(el);
            ceApplyEntryToEl(el, fields[el.dataset.ceField]);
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
            document.querySelectorAll("ce-repeater").forEach((container) => {
                if (container.closest("ce-relative")) return;
                ceBindRepeater(container, fields, send, syncRepeater);
            });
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
        }

        if (type === "media-selected") {
            const { key, url, repeaterKey: rKey, itemIdx } = payload;
            if (rKey) {
                const container = [...document.querySelectorAll("ce-repeater")].find((c) => ceRepeaterKey(c) === rKey);
                if (!container) return;
                const item = ceRItems(container).find((el) => el.dataset.ceIdx === itemIdx);
                const img = item?.dataset.ceField === key ? item : item?.querySelector(`[data-ce-field="${key}"]`);
                if (img) {
                    img.src = url;
                    delete img.dataset.ceDeleted;
                }
                syncRepeater(container);
            } else {
                fields[key] = { value: url, _deleted: false };
                const img = document.querySelector(`[data-ce-field="${key}"]`);
                if (img) {
                    img.src = url;
                    delete img.dataset.ceDeleted;
                }
                send("field-change", { fields });
            }
        }

        if (type === "request-sync") {
            document.querySelectorAll("ce-repeater").forEach((container) => {
                if (container.closest("ce-relative")) return;
                fields[ceRepeaterKey(container)] = { items: ceRItems(container).map(ceSnapshotItem) };
            });
            syncRelativeFields();
            send("fields-synced", { fields });
            return;
        }

        if (type === "link-updated") {
            const { key, repeaterKey: rKey, itemIdx, text, href, target } = payload;
            const applyLinkToEl = (el) => {
                const textTarget = el.querySelector("*") || el;
                textTarget.textContent = text || el.dataset.ceDefault || "";
                el.dataset.ceHref = href;
                el.dataset.ceTarget = target;
            };
            if (rKey) {
                const container = [...document.querySelectorAll("ce-repeater")].find((c) => ceRepeaterKey(c) === rKey);
                if (!container) return;
                const items = ceRItems(container);
                const item = items.find((el) => el.dataset.ceIdx === itemIdx);
                const el = item?.dataset.ceField === key ? item : item?.querySelector(`[data-ce-field="${key}"]`);
                if (el) applyLinkToEl(el);
                syncRepeater(container);
            } else {
                const el = document.querySelector(`[data-ce-field="${key}"]`);
                if (el) applyLinkToEl(el);
                fields[key] = { value: { text, href, target }, _deleted: false };
                syncRelativeFields();
                send("field-change", { fields });
            }
            return;
        }

        if (type === "form-updated") {
            const { formId, shortcode, cfFormId } = payload;
            const el = document.querySelector(`ce-form[id="${formId}"]`);
            if (el) el._ceRenderForm?.(shortcode, cfFormId);
            fields["form_" + formId] = { shortcode, form_id: cfFormId };
            send("field-change", { fields });
            return;
        }

        if (type === "relative-updated") {
            const { relativeId, ids } = payload;
            const container = document.querySelector(`ce-relative[id="${relativeId}"]`);
            if (!container) return;
            container._ceRenderRelative?.(ids);
            send("field-change", { fields });
        }

        if (type === "section-updated") {
            const { sectionId, settings } = payload;
            fields["section_" + sectionId] = settings;
            const el = document.querySelector(`[data-ce-section="${sectionId}"]`);
            if (el) ceApplySectionSettings(el, settings);
            send("field-change", { fields });
        }
    });

    send("ready");
}
