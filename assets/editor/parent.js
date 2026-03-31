function initParentEditor() {
    const root = document.getElementById("ce-editor-root");
    if (!root) return;

    const NONCE = root.dataset.nonce;
    const AJAX_URL = root.dataset.ajaxUrl;
    const PREVIEW_NONCE = root.dataset.previewNonce || "";
    const POST_ID = root.dataset.postId;

    let fields = {};
    let isDirty = false;

    try {
        const parsed = JSON.parse(root.dataset.fields || "{}");
        fields = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {}

    const watchTemplateSelect = () => {
        const select = document.getElementById("page_template");
        if (!select) return;
        select.addEventListener("change", () => {
            const tpl = select.value;
            if (!tpl || tpl === "default") renderNoTemplate();
            else renderEditor(tpl);
        });
    };

    const renderNoTemplate = () => {
        root.dataset.hasTemplate = "0";
        root.innerHTML = '<p style="padding:16px;color:#888;">Выберите шаблон страницы, чтобы активировать редактор.</p>';
    };

    const renderEditor = (tpl) => {
        root.dataset.hasTemplate = "1";
        root.innerHTML = `<div id="ce-toolbar">
                <span id="ce-status"></span>
            </div>
            <div id="ce-canvas-wrapper">
                <div id="ce-loading">Загрузка шаблона...</div>
                <iframe id="ce-iframe" frameborder="0" scrolling="no"></iframe>
            </div>`;
        isDirty = false;
        bindEditorUI();
        loadTemplate(tpl);
    };

    const bindSaveButton = () => {
        const saveBtn = document.getElementById("ce-save-btn");
        if (!saveBtn) return;

        saveBtn.addEventListener("click", () => {
            const titleInput = document.getElementById("title") || document.getElementById("post_title");
            const title = titleInput?.value?.trim() || "";
            if (!title) {
                titleInput?.focus();
                titleInput?.closest(".postbox, #titlediv, .ce-title-wrap")?.classList.add("ce-title-error");
                alert("Пожалуйста, заполните название записи перед сохранением.");
                return;
            }

            const iframe = document.getElementById("ce-iframe");
            saveBtn.disabled = true;
            saveBtn.textContent = "Сохранение...";

            const doSave = () => {
                const input = document.getElementById("_ce_fields_input");
                if (input) input.value = JSON.stringify(fields);
                isDirty = false;
                saveBtn.textContent = "Сохранить";
                saveBtn.disabled = false;

                const postForm = document.getElementById("post");
                if (postForm) {
                    const statusInput = document.createElement("input");
                    statusInput.type = "hidden";
                    statusInput.name = "post_status";
                    statusInput.value = "publish";
                    postForm.appendChild(statusInput);
                    postForm.submit();
                }
            };

            if (!iframe?.contentWindow) {
                doSave();
                return;
            }

            const onSync = (e) => {
                if (!e.data || e.data.source !== "ce-editor" || e.data.type !== "fields-synced") return;
                window.removeEventListener("message", onSync);
                fields = e.data.payload.fields;
                doSave();
            };
            window.addEventListener("message", onSync);
            iframe.contentWindow.postMessage({ source: "ce-parent", type: "request-sync" }, window.location.origin);
            iframe.contentWindow.document?.activeElement?.blur();
        });
    };

    let messageHandler = null;

    const bindEditorUI = () => {
        if (messageHandler) {
            window.removeEventListener("message", messageHandler);
            messageHandler = null;
        }

        messageHandler = (e) => {
            if (!e.data || e.data.source !== "ce-editor") return;
            const { type, payload } = e.data;
            const iframe = document.getElementById("ce-iframe");
            const loading = document.getElementById("ce-loading");
            if (!iframe) return;
            if (type === "ready") {
                if (loading) loading.style.display = "none";
                iframe.style.display = "block";
                iframe.contentWindow.postMessage({ source: "ce-parent", type: "init", payload: { fields, ajaxUrl: AJAX_URL, nonce: NONCE } }, window.location.origin);
            }
            if (type === "resize") {
                const newH = payload.height;
                const curH = parseFloat(iframe.style.height) || 0;
                iframe.style.transition = newH < curH ? "none" : "height 0.15s ease";
                iframe.style.height = newH + "px";
                const wrapper = document.getElementById("ce-canvas-wrapper");
                if (wrapper) wrapper.style.height = newH * 0.755 + "px";
            }
            if (type === "field-change") {
                fields = payload.fields;
                isDirty = true;
            }
            if (type === "fields-synced") {
                fields = payload.fields;
            }
            if (type === "open-media") openMediaPicker(payload, iframe);
            if (type === "open-link-modal") openLinkModal(payload, iframe);
            if (type === "open-link-file-modal") openLinkFileModal(payload, iframe);
            if (type === "open-relative-modal") openRelativeModal(payload, iframe);
            if (type === "open-section-modal") openSectionModal(payload, iframe);
            if (type === "open-form-modal") openFormModal(payload, iframe);
        };
        window.addEventListener("message", messageHandler);
    };

    const openLinkModal = (() => {
        let overlay = null;
        let _payload = null;
        let _iframe = null;

        const svgClose = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M12 4L4 12M4 4l8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

        const build = () => {
            const ov = document.createElement("div");
            ov.className = "ce-editor-modal-overlay";
            ov.innerHTML = `<div class="ce-editor-modal">
                <div class="ce-editor-modal__header">
                    <span class="ce-editor-modal__title">Редактировать ссылку</span>
                    <button class="ce-editor-modal__close" data-lclose>${svgClose}</button>
                </div>
                <div class="ce-editor-modal__body">
                    <label class="ce-editor-modal__label">Текст<input class="ce-editor-modal__input" data-ltext type="text"></label>
                    <label class="ce-editor-modal__label">URL<input class="ce-editor-modal__input" data-lhref type="text" placeholder="https://"></label>
                    <label class="ce-editor-modal__label ce-editor-modal__label--row">
                        <input data-ltarget type="checkbox"> Открывать в новой вкладке
                    </label>
                </div>
                <div class="ce-editor-modal__footer">
                    <button class="ce-editor-modal__btn ce-editor-modal__btn--cancel" data-lcancel>Отмена</button>
                    <button class="ce-editor-modal__btn ce-editor-modal__btn--save" data-lsave>Сохранить</button>
                </div>
            </div>`;
            ov.querySelector("[data-lclose]").onclick = close;
            ov.querySelector("[data-lcancel]").onclick = close;
            ov.querySelector("[data-lsave]").onclick = save;
            ov.addEventListener("mousedown", (e) => {
                if (e.target === ov) close();
            });
            document.body.appendChild(ov);
            return ov;
        };

        const open = (payload, iframe) => {
            if (!overlay) overlay = build();
            _payload = payload;
            _iframe = iframe;
            const p = ceParseLinkValParent(payload.value);
            overlay.querySelector("[data-ltext]").value = p?.text ?? payload.defaultText ?? "";
            overlay.querySelector("[data-lhref]").value = p?.href ?? "";
            overlay.querySelector("[data-ltarget]").checked = (p?.target ?? "") === "_blank";
            overlay.classList.add("is-open");
        };

        const save = () => {
            if (!_payload || !_iframe) return;
            const text = overlay.querySelector("[data-ltext]").value.trim();
            const href = overlay.querySelector("[data-lhref]").value.trim();
            const target = overlay.querySelector("[data-ltarget]").checked ? "_blank" : "";
            _iframe.contentWindow.postMessage(
                { source: "ce-parent", type: "link-updated", payload: { key: _payload.key, repeaterKey: _payload.repeaterKey, itemIdx: _payload.itemIdx, text, href, target } },
                window.location.origin,
            );
            isDirty = true;
            close();
        };

        const close = () => {
            overlay?.classList.remove("is-open");
            _payload = null;
            _iframe = null;
        };

        return open;
    })();

    const openLinkFileModal = (() => {
        let overlay = null;
        let _payload = null;
        let _iframe = null;

        const svgClose = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M12 4L4 12M4 4l8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

        const build = () => {
            const ov = document.createElement("div");
            ov.className = "ce-editor-modal-overlay";
            ov.innerHTML = `<div class="ce-editor-modal">
            <div class="ce-editor-modal__header">
                <span class="ce-editor-modal__title">Редактировать ссылку на файл</span>
                <button class="ce-editor-modal__close" data-lfclose>${svgClose}</button>
            </div>
            <div class="ce-editor-modal__body">
                <label class="ce-editor-modal__label">Текст ссылки
                    <input class="ce-editor-modal__input" data-lftext type="text" placeholder="Текст кнопки">
                </label>
                <label class="ce-editor-modal__label">Файл
                    <div style="display:flex; gap:8px; margin-top:6px;">
                        <input class="ce-editor-modal__input" data-lfurl type="text" placeholder="https:// или выберите файл" readonly style="flex:1; background:var(--color-input,#2a2a2a);">
                        <button type="button" class="ce-editor-modal__btn ce-editor-modal__btn--secondary" data-lfselect>Выбрать файл</button>
                    </div>
                </label>
            </div>
            <div class="ce-editor-modal__footer">
                <button class="ce-editor-modal__btn ce-editor-modal__btn--cancel" data-lfcancel>Отмена</button>
                <button class="ce-editor-modal__btn ce-editor-modal__btn--save" data-lfsave>Сохранить</button>
            </div>
        </div>`;

            ov.querySelector("[data-lfclose]").onclick = close;
            ov.querySelector("[data-lfcancel]").onclick = close;
            ov.querySelector("[data-lfsave]").onclick = save;
            ov.querySelector("[data-lfselect]").onclick = openMedia;
            ov.addEventListener("mousedown", (e) => {
                if (e.target === ov) close();
            });
            document.body.appendChild(ov);
            return ov;
        };

        const openMedia = () => {
            const frame = wp.media({ title: "Выберите файл", button: { text: "Выбрать" }, multiple: false });
            frame.on("select", () => {
                const attachment = frame.state().get("selection").first().toJSON();
                const url = attachment.url;
                const urlInput = overlay.querySelector("[data-lfurl]");
                if (urlInput) urlInput.value = url;
            });
            frame.open();
        };

        const open = (payload, iframe) => {
            if (!overlay) overlay = build();
            _payload = payload;
            _iframe = iframe;

            overlay.querySelector("[data-lftext]").value = payload.currentText || payload.defaultText || "";
            overlay.querySelector("[data-lfurl]").value = payload.currentHref || "";
            overlay.classList.add("is-open");
        };

        const save = () => {
            if (!_payload || !_iframe) return;
            const text = overlay.querySelector("[data-lftext]").value.trim();
            const href = overlay.querySelector("[data-lfurl]").value.trim();

            _iframe.contentWindow.postMessage(
                {
                    source: "ce-parent",
                    type: "link-file-updated",
                    payload: {
                        key: _payload.key,
                        repeaterKey: _payload.repeaterKey,
                        itemIdx: _payload.itemIdx,
                        text,
                        href,
                    },
                },
                window.location.origin,
            );
            isDirty = true;
            close();
        };

        const close = () => {
            overlay?.classList.remove("is-open");
            _payload = null;
            _iframe = null;
        };

        return open;
    })();

    const openSectionModal = (() => {
        let overlay = null;
        let _payload = null;
        let _iframe = null;

        const svgClose = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M12 4L4 12M4 4l8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

        const hasWpColorPicker = typeof jQuery !== "undefined" && typeof jQuery.fn.wpColorPicker === "function";

        let _currentBg = "";

        const build = () => {
            const ov = document.createElement("div");
            ov.className = "ce-editor-modal-overlay";
            ov.innerHTML = `<div class="ce-editor-modal ce-section-modal">
                <div class="ce-editor-modal__header">
                    <span class="ce-editor-modal__title">Настройки секции</span>
                    <button class="ce-editor-modal__close" data-sclose>${svgClose}</button>
                </div>
                <div class="ce-editor-modal__body">
                    <label class="ce-editor-modal__label ce-editor-modal__label--row">
                        <input data-shidden type="checkbox"> Скрыть блок
                    </label>
                    <label class="ce-editor-modal__label ce-editor-modal__label--row">
                        <input data-sanimate type="checkbox"> Анимировать
                    </label>
                    <label class="ce-editor-modal__label" style="position:relative">Цвет фона
                        <div style="margin-top:6px">
                            <input data-sbg type="text" value="" placeholder="#ffffff"
                                style="background:var(--color-button,#272727);border:1px solid var(--color-input,#3f3f47);border-radius:var(--card-radius-xs,0.625rem);padding:6px 10px;font-size:13px;color:var(--color-text,#fff);width:120px;outline:none;">
                        </div>
                    </label>
                </div>
                <div class="ce-editor-modal__footer">
                    <button class="ce-editor-modal__btn ce-editor-modal__btn--cancel" data-scancel>Отмена</button>
                    <button class="ce-editor-modal__btn ce-editor-modal__btn--save" data-ssave>Сохранить</button>
                </div>
            </div>`;
            ov.querySelector("[data-sclose]").onclick = close;
            ov.querySelector("[data-scancel]").onclick = close;
            ov.querySelector("[data-ssave]").onclick = save;
            ov.addEventListener("mousedown", (e) => {
                if (e.target === ov) close();
            });
            document.body.appendChild(ov);

            if (hasWpColorPicker) {
                jQuery(ov.querySelector("[data-sbg]")).wpColorPicker({
                    defaultColor: "",
                    hide: true,
                    palettes: true,
                    change: (_evt, ui) => {
                        _currentBg = ui.color.toString();
                    },
                    clear: () => {
                        _currentBg = "";
                    },
                });
            } else {
                ov.querySelector("[data-sbg]").addEventListener("input", (e) => {
                    _currentBg = e.target.value.trim();
                });
            }

            return ov;
        };

        const setBgValue = (val) => {
            _currentBg = val || "";
            const inp = overlay.querySelector("[data-sbg]");
            if (hasWpColorPicker) {
                jQuery(inp).wpColorPicker("color", _currentBg);
            } else {
                inp.value = _currentBg;
            }
        };

        const open = (payload, iframe) => {
            if (!overlay) overlay = build();
            _payload = payload;
            _iframe = iframe;
            const cur = payload.current || {};
            overlay.querySelector("[data-shidden]").checked = !!cur.hidden;
            overlay.querySelector("[data-sanimate]").checked = !!cur.animate;
            setBgValue(cur.bg || "");
            overlay.classList.add("is-open");
        };

        const save = () => {
            if (!_payload || !_iframe) return;
            const hidden = overlay.querySelector("[data-shidden]").checked;
            const animate = overlay.querySelector("[data-sanimate]").checked;
            _iframe.contentWindow.postMessage(
                { source: "ce-parent", type: "section-updated", payload: { sectionId: _payload.sectionId, settings: { hidden, animate, bg: _currentBg } } },
                window.location.origin,
            );
            isDirty = true;
            close();
        };

        const close = () => {
            overlay?.classList.remove("is-open");
            _payload = null;
            _iframe = null;
        };

        return open;
    })();

    const ceParseLinkValParent = (val) => {
        if (!val) return null;
        if (typeof val === "object") return val;
        try {
            return JSON.parse(val);
        } catch {
            return null;
        }
    };

    const openMediaPicker = ({ key, repeaterKey, itemIdx }, iframe) => {
        const frame = wp.media({ title: "Выберите изображение", button: { text: "Выбрать" }, multiple: false });
        frame.on("select", () => {
            const url = frame.state().get("selection").first().toJSON().url;
            iframe.contentWindow.postMessage({ source: "ce-parent", type: "media-selected", payload: { key, url, repeaterKey, itemIdx } }, window.location.origin);
            isDirty = true;
        });
        frame.open();
    };

    window.addEventListener("beforeunload", (e) => {
        if (!isDirty) return;
        e.preventDefault();
        e.returnValue = "";
    });

    const openFormModal = (() => {
        let overlay = null;
        let _payload = null;
        let _iframe = null;

        const svgClose = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M12 4L4 12M4 4l8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

        const build = () => {
            const ov = document.createElement("div");
            ov.className = "ce-editor-modal-overlay";
            ov.innerHTML = `<div class="ce-editor-modal">
                <div class="ce-editor-modal__header">
                    <span class="ce-editor-modal__title">Выбрать форму</span>
                    <button class="ce-editor-modal__close" data-fclose>${svgClose}</button>
                </div>
                <div class="ce-editor-modal__body">
                    <div data-flist style="display:flex;flex-direction:column;gap:6px;"></div>
                </div>
                <div class="ce-editor-modal__footer">
                    <button class="ce-editor-modal__btn ce-editor-modal__btn--cancel" data-fcancel>Отмена</button>
                    <button class="ce-editor-modal__btn ce-editor-modal__btn--save" data-fsave>Сохранить</button>
                </div>
            </div>`;
            ov.querySelector("[data-fclose]").onclick = close;
            ov.querySelector("[data-fcancel]").onclick = close;
            ov.querySelector("[data-fsave]").onclick = save;
            ov.addEventListener("mousedown", (e) => {
                if (e.target === ov) close();
            });
            document.body.appendChild(ov);
            return ov;
        };

        const fetchForms = () => {
            const list = overlay.querySelector("[data-flist]");
            list.innerHTML = "<span style='font-size:12px;color:var(--c-muted,#777)'>Загрузка...</span>";
            fetch(`${AJAX_URL}?action=ce_get_forms&nonce=${NONCE}`)
                .then((r) => r.json())
                .then((data) => {
                    list.innerHTML = "";
                    if (!data.success || !data.data.length) {
                        list.innerHTML = "<span style='font-size:12px;color:var(--c-muted,#777)'>Формы не найдены</span>";
                        return;
                    }
                    data.data.forEach((form) => {
                        const btn = document.createElement("button");
                        btn.type = "button";
                        btn.className = "ce-editor-modal__btn ce-editor-modal__btn--cancel";
                        btn.style.cssText = "text-align:left;justify-content:flex-start;width:100%;";
                        btn.textContent = form.title;
                        btn._ceFormId = form.id;
                        btn.addEventListener("click", () => selectForm(form.shortcode, form.id));
                        list.appendChild(btn);
                    });
                });
        };

        let _selected = null;

        const selectForm = (shortcode, formId) => {
            _selected = { shortcode, formId };
            overlay.querySelectorAll("[data-flist] button").forEach((b) => {
                b.classList.remove("ce-editor-modal__btn--save");
                b.classList.toggle("ce-editor-modal__btn--cancel", b._ceFormId !== formId);
                b.classList.toggle("ce-editor-modal__btn--save", b._ceFormId === formId);
            });
        };

        const save = () => {
            if (!_payload || !_iframe || !_selected) return;
            _iframe.contentWindow.postMessage(
                { source: "ce-parent", type: "form-updated", payload: { formId: _payload.formId, shortcode: _selected.shortcode, cfFormId: _selected.formId } },
                window.location.origin,
            );
            isDirty = true;
            close();
        };

        const open = (payload, iframe) => {
            if (!overlay) overlay = build();
            _payload = payload;
            _iframe = iframe;
            _selected = null;
            overlay.classList.add("is-open");
            fetchForms();
        };

        const close = () => {
            overlay?.classList.remove("is-open");
            _payload = null;
            _iframe = null;
            _selected = null;
        };

        return open;
    })();

    function loadTemplate(tpl = null) {
        const iframe = document.getElementById("ce-iframe");
        if (!iframe) return;

        const previewUrl = new URL(AJAX_URL);
        previewUrl.searchParams.set("action", "ce_preview");
        previewUrl.searchParams.set("post_id", POST_ID);
        previewUrl.searchParams.set("nonce", PREVIEW_NONCE);
        if (tpl) previewUrl.searchParams.set("ce_template", tpl);
        iframe.src = previewUrl.toString();
    }

    bindSaveButton();

    if (root.dataset.hasTemplate === "1") {
        bindEditorUI();
        const initialTpl = document.getElementById("page_template")?.value || null;
        loadTemplate(initialTpl);
    }

    watchTemplateSelect();

    initRelativeModal({
        NONCE,
        AJAX_URL,
        getFields: () => fields,
        setFields: (f) => {
            fields = f;
        },
    });
}
