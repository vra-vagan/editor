function ceBindForms(fields, send, ajaxUrl, nonce) {
    document.querySelectorAll("ce-form").forEach((el) => {
        const id = el.getAttribute("id") || "0";
        const key = "form_" + id;

        const fetchAndRender = (formId, container) => {
            fetch(`${ajaxUrl}?action=ce_render_form&nonce=${nonce}&form_id=${formId}`)
                .then((r) => r.json())
                .then((data) => {
                    if (data.success) container.innerHTML = data.data;
                });
        };

        const render = (shortcode, formId) => {
            el.innerHTML = "";
            if (shortcode) {
                const wrapper = document.createElement("div");
                wrapper.className = "ce-form-wrapper";

                const overlay = document.createElement("div");
                overlay.className = "ce-form-overlay";

                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "ce-relative-edit-btn";
                btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5a1.414 1.414 0 012 2L5 13H3v-2L11.5 2.5z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg> Изменить`;
                btn.addEventListener("click", () => send("open-form-modal", { formId: id }));
                overlay.appendChild(btn);

                wrapper.addEventListener("mouseenter", () => overlay.style.display = "flex");
                wrapper.addEventListener("mouseleave", () => overlay.style.display = "none");

                wrapper.appendChild(overlay);

                const formContent = document.createElement("div");
                formContent.className = "ce-form-content";
                if (formId) fetchAndRender(formId, formContent);
                wrapper.appendChild(formContent);
                el.appendChild(wrapper);
            } else {
                const empty = document.createElement("div");
                empty.className = "ce-form-empty";
                const btn = document.createElement("div");
                btn.className = "ce-relative-empty-state";
                btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5a1.414 1.414 0 012 2L5 13H3v-2L11.5 2.5z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg> Выбрать форму`;
                btn.addEventListener("click", () => send("open-form-modal", { formId: id }));
                empty.appendChild(btn);
                el.appendChild(empty);
            }
        };

        const saved = fields[key] || {};
        const savedFormId = saved.form_id ? parseInt(saved.form_id) : null;
        render(saved.shortcode || "", savedFormId);

        el._ceRenderForm = (shortcode, formId) => {
            fields[key] = { shortcode, form_id: formId };
            render(shortcode, formId);
        };
    });
}
