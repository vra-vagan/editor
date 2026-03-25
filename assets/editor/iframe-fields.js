function ceBindFlatFields(fields, send, syncRelativeFields, fieldHoverApi) {
    document.querySelectorAll("a[data-ce-field]").forEach((el) => {
        el.dataset.ceHrefDefault = el.getAttribute("href") || "";
        el.dataset.ceTargetDefault = el.getAttribute("target") || "";
    });

    ceDisableLinks();
    document.querySelectorAll("img").forEach((img) => {
        img.style.pointerEvents = "all";
    });

    document.querySelectorAll("[data-ce-field]").forEach((el) => {
        if (el.closest("ce-relative-container") || el.closest("ce-relative-tabs")) return;
        const type = ceFieldType(el);
        if (!type) return;
        if (!el.dataset.ceDefault) el.dataset.ceDefault = ceGetRawDefault(el);
        if (type === "text") {
            el.contentEditable = "false";
            el.spellcheck = false;
        }
    });

    const getFieldContext = (el) => {
        if (!el.dataset.ceField) return null;
        if (el.closest("ce-relative-container") || el.closest("ce-relative-tabs")) return null;
        const repeater = el.closest("ce-repeater");
        if (repeater) {
            const item = ceRItems(repeater).find((i) => i === el || i.contains(el));
            return { isRepeater: true, repeater, item };
        }
        return { isRepeater: false };
    };

    const syncField = (el, context) => {
        if (context.isRepeater) {
            const key = el.dataset.ceField;
            const v = el.textContent.trim();
            if (!v) {
                el.textContent = el.dataset.ceDefault || "";
                el.dataset.ceDeleted = "1";
            } else {
                delete el.dataset.ceDeleted;
            }
            const syncFn = context.repeater._ceSyncRepeater;
            if (syncFn) syncFn(context.repeater);
        } else {
            const key = el.dataset.ceField;
            const v = el.textContent.trim();
            const def = el.dataset.ceDefault || "";
            if (!v) {
                el.textContent = def;
                el.dataset.ceDeleted = "1";
                fields[key] = { value: def, _deleted: true };
            } else {
                delete el.dataset.ceDeleted;
                fields[key] = { value: v, _deleted: false };
            }
            syncRelativeFields();
            send("field-change", { fields });
        }
    };

    document.addEventListener("mousedown", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el) return;
        const ctx = getFieldContext(el);
        if (!ctx || ceFieldType(el) !== "text") return;
        if (ctx.isRepeater) return;
        const hit = document.elementFromPoint(e.clientX, e.clientY);
        if (!hit || !el.contains(hit)) return;
        el.contentEditable = "true";
        setTimeout(() => el.focus(), 0);
    });

    document.addEventListener("focusin", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el) return;
        const ctx = getFieldContext(el);
        if (!ctx || ceFieldType(el) !== "text") return;
        el.contentEditable = "true";
        if (el.dataset.ceDeleted === "1") {
            el.textContent = "";
            delete el.dataset.ceDeleted;
        }
    });

    document.addEventListener("focusout", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el) return;
        const ctx = getFieldContext(el);
        if (!ctx || ceFieldType(el) !== "text") return;
        el.contentEditable = "false";
        syncField(el, ctx);
    });

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        const el = e.target.closest("[data-ce-field]");
        if (!el) return;
        const ctx = getFieldContext(el);
        if (!ctx || ceFieldType(el) !== "text") return;
        e.preventDefault();
        el.blur();
        if (!ctx.isRepeater) fieldHoverApi?.hideFocus();
    });

    document.addEventListener("paste", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el) return;
        const ctx = getFieldContext(el);
        if (!ctx || ceFieldType(el) !== "text") return;
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain");
        document.execCommand("insertText", false, text);
    });

    document.addEventListener("click", (e) => {
        const el = e.target.closest("[data-ce-field]");
        if (!el) return;
        const ctx = getFieldContext(el);
        if (!ctx) return;
        const type = ceFieldType(el);
        const key = el.dataset.ceField;

        if (type === "link") {
            e.preventDefault();
            e.stopPropagation();
            const textSource = el.querySelector("*") || el;
            const currentText = textSource.textContent.trim();
            const currentHref = el.dataset.ceHref || el.dataset.ceHrefDefault || "";
            const currentTarget = el.dataset.ceTarget || el.dataset.ceTargetDefault || "";
            let value;
            if (ctx.isRepeater) {
                const item = ctx.item;
                const itemData = fields[ceRepeaterKey(ctx.repeater)]?.items?.find((i) => i._idx === item?.dataset.ceIdx);
                value = itemData?.[key]?.value ?? { text: currentText, href: currentHref, target: currentTarget };
            } else {
                value = fields[key]?.value ?? { text: currentText, href: currentHref, target: currentTarget };
            }
            send("open-link-modal", {
                key,
                repeaterKey: ctx.isRepeater ? ceRepeaterKey(ctx.repeater) : null,
                itemIdx: ctx.isRepeater ? ctx.item?.dataset.ceIdx : null,
                value,
                defaultText: el.dataset.ceDefault || currentText,
            });
        }

        if (type === "image") {
            e.preventDefault();
            e.stopPropagation();
            send("open-media", {
                key,
                repeaterKey: ctx.isRepeater ? ceRepeaterKey(ctx.repeater) : null,
                itemIdx: ctx.isRepeater ? ctx.item?.dataset.ceIdx : null,
            });
        }
    });
}
