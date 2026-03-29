function ceBindForms(fields, send, ajaxUrl, nonce) {
    const svgEdit = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5a1.414 1.414 0 012 2L5 13H3v-2L11.5 2.5z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    document.querySelectorAll("[data-ce-form]").forEach((el) => {
        const id = el.getAttribute("data-ce-form") || "0";
        const key = "form_" + id;

        if (el.parentElement) el.parentElement.style.position = "relative";

        const overlay = document.createElement("div");
        overlay.className = "ce-edit-overlay";
        const overlayBtn = document.createElement("button");
        overlayBtn.type = "button";
        overlayBtn.className = "ce-edit-btn";
        overlayBtn.innerHTML = svgEdit + " Изменить";
        overlayBtn.addEventListener("click", () => send("open-form-modal", { formId: id }));
        overlay.appendChild(overlayBtn);
        el.parentElement?.appendChild(overlay);
        overlay.style.display = "none";

        const emptyState = document.createElement("div");
        emptyState.className = "ce-empty-state";
        emptyState.innerHTML = svgEdit + " Выбрать форму";
        emptyState.addEventListener("click", () => send("open-form-modal", { formId: id }));

        const showEmpty = () => {
            overlay.style.display = "none";
            el.innerHTML = "";
            el.appendChild(emptyState);
        };

        const showForm = (html) => {
            el.innerHTML = "";
            emptyState.remove();
            const formContent = document.createElement("div");
            formContent.className = "ce-form-content";
            formContent.innerHTML = html;
            el.appendChild(formContent);
            overlay.style.display = "";
        };

        const fetchAndShow = (formId) => {
            fetch(`${ajaxUrl}?action=ce_render_form&nonce=${nonce}&form_id=${formId}`)
                .then((r) => r.json())
                .then((data) => {
                    if (data.success) {
                        showForm(data.data);
                    } else {
                        showEmpty();
                    }
                });
        };

        const saved = fields[key] || {};
        const savedFormId = saved.form_id ? parseInt(saved.form_id) : null;

        el.innerHTML = "";

        if (saved.shortcode && savedFormId) {
            fetchAndShow(savedFormId);
        } else {
            showEmpty();
        }

        el._ceRenderForm = (shortcode, formId) => {
            fields[key] = { shortcode, form_id: formId };
            if (shortcode && formId) {
                fetchAndShow(formId);
            } else {
                showEmpty();
            }
        };
    });
}
