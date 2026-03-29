function initRelativeModal({ NONCE, AJAX_URL, getFields, setFields }) {
    const svgGrip = `<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="3.5" cy="2" r="1" fill="currentColor"/><circle cx="8.5" cy="2" r="1" fill="currentColor"/><circle cx="3.5" cy="6" r="1" fill="currentColor"/><circle cx="8.5" cy="6" r="1" fill="currentColor"/><circle cx="3.5" cy="10" r="1" fill="currentColor"/><circle cx="8.5" cy="10" r="1" fill="currentColor"/></svg>`;
    const svgXClose = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M12 4L4 12M4 4l8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    const svgRemove = `<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M9 3L3 9M3 3l6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;

    let modal = null;
    let selectedIds = [];
    let allItems = [];
    let postType = "";
    let relativeId = "";
    let relativeIframe = null;

    let currentPage = 1;
    let hasMore = false;
    let isLoading = false;
    let scrollSentinel = null;
    let scrollObserver = null;

    const buildModal = () => {
        const ov = document.createElement("div");
        ov.className = "ce-relative-modal-overlay";
        ov.innerHTML = `<div class="ce-relative-modal">
            <div class="ce-relative-modal__header">
                <span class="ce-relative-modal__title">Выбор записей</span>
                <button class="ce-relative-modal__close" data-rel-close>${svgXClose}</button>
            </div>
            <div class="ce-relative-modal__body">
                <div class="ce-relative-modal__left">
                    <div class="ce-relative-modal__col-title">Все записи</div>
                    <div class="ce-relative-modal__list" data-rel-list></div>
                </div>
                <div class="ce-relative-modal__right">
                    <div class="ce-relative-modal__col-title">Выбрано</div>
                    <div class="ce-relative-modal__selected-list" data-rel-selected></div>
                </div>
            </div>
            <div class="ce-relative-modal__footer">
                <button class="ce-relative-modal__btn ce-relative-modal__btn--cancel" data-rel-cancel>Отмена</button>
                <button class="ce-relative-modal__btn ce-relative-modal__btn--save" data-rel-save>Сохранить</button>
            </div>
        </div>`;

        ov.querySelector("[data-rel-close]").onclick = close;
        ov.querySelector("[data-rel-cancel]").onclick = close;
        ov.querySelector("[data-rel-save]").onclick = save;
        ov.addEventListener("mousedown", (e) => {
            if (e.target === ov) close();
        });
        bindDnD(ov.querySelector("[data-rel-selected]"));

        document.body.appendChild(ov);
        return ov;
    };

    const open = ({ relativeId: rid, postType: pt, currentIds }, iframe) => {
        if (!modal) modal = buildModal();
        selectedIds = Array.isArray(currentIds) ? [...currentIds] : [];
        postType = pt;
        relativeId = rid;
        relativeIframe = iframe;
        allItems = [];
        currentPage = 1;
        hasMore = false;
        isLoading = false;

        modal.querySelector("[data-rel-list]").innerHTML = "<p class='ce-modal-loading'>Загрузка...</p>";
        modal.querySelector("[data-rel-selected]").innerHTML = "";
        modal.classList.add("is-open");
        fetchItems(1);
    };

    const close = () => modal?.classList.remove("is-open");

    const save = () => {
        const saveBtn = modal.querySelector("[data-rel-save]");
        saveBtn.disabled = true;
        saveBtn.textContent = "Сохранение...";

        const ids = [...selectedIds];
        const doSave = (prefetched = false) => {
            const fields = getFields();
            fields["relative_" + relativeId] = { ids };
            setFields(fields);
            if (!prefetched) {
                relativeIframe?.contentWindow.postMessage(
                    { source: "ce-parent", type: "relative-updated", payload: { relativeId, ids, items: allItems.filter((i) => ids.includes(i.id)) } },
                    window.location.origin,
                );
            }
            close();
            saveBtn.disabled = false;
            saveBtn.textContent = "Сохранить";
        };

        if (!ids.length || !AJAX_URL || !NONCE) {
            doSave();
            return;
        }

        const params = new URLSearchParams({ action: "ce_get_relative_data", nonce: NONCE });
        ids.forEach((id) => params.append("ids[]", id));
        fetch(`${AJAX_URL}?${params}`)
            .then((r) => r.json())
            .then((res) => {
                if (res.success) {
                    relativeIframe?.contentWindow.postMessage(
                        { source: "ce-parent", type: "relative-prefetched", payload: { relativeId, ids, data: res.data } },
                        window.location.origin,
                    );
                    doSave(true);
                } else {
                    doSave();
                }
            })
            .catch(() => doSave());
    };

    const fetchItems = (page) => {
        if (isLoading) return;
        isLoading = true;

        const params = new URLSearchParams({ action: "ce_get_post_type", nonce: NONCE, post_type: postType, page });
        fetch(`${AJAX_URL}?${params}`)
            .then((r) => r.json())
            .then((data) => {
                isLoading = false;
                if (!data.success) return;

                const newItems = data.data.items ?? [];
                hasMore = data.data.has_more ?? false;

                if (page === 1) {
                    allItems = newItems;
                    renderList();
                    renderSelected();
                } else {
                    allItems = [...allItems, ...newItems];
                    appendItems(newItems);
                }

                currentPage = page;
                updateSentinel();
            })
            .catch(() => {
                isLoading = false;
            });
    };

    const updateSentinel = () => {
        const list = modal.querySelector("[data-rel-list]");

        if (scrollObserver) {
            scrollObserver.disconnect();
            scrollObserver = null;
        }
        if (scrollSentinel) {
            scrollSentinel.remove();
            scrollSentinel = null;
        }

        if (!hasMore) return;

        scrollSentinel = document.createElement("div");
        scrollSentinel.className = "ce-relative-modal__sentinel";
        list.appendChild(scrollSentinel);

        scrollObserver = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && !isLoading) {
                    fetchItems(currentPage + 1);
                }
            },
            { root: list, threshold: 0.1 },
        );

        scrollObserver.observe(scrollSentinel);
    };

    const renderList = () => {
        const list = modal.querySelector("[data-rel-list]");
        list.innerHTML = "";
        appendItems(allItems);
    };

    const appendItems = (items) => {
        const list = modal.querySelector("[data-rel-list]");

        if (scrollSentinel) scrollSentinel.remove();

        items.forEach((item) => {
            const sel = selectedIds.includes(item.id);
            const div = document.createElement("div");
            div.className = "ce-relative-modal__item" + (sel ? " is-selected" : "");
            div.dataset.relItemId = item.id;
            div.innerHTML = `<span class="ce-relative-modal__item-title">${item.title}</span>`;
            div.addEventListener("click", () => {
                if (selectedIds.includes(item.id)) {
                    selectedIds = selectedIds.filter((id) => id !== item.id);
                    div.classList.remove("is-selected");
                } else {
                    selectedIds.push(item.id);
                    div.classList.add("is-selected");
                }
                renderSelected();
            });
            list.appendChild(div);
        });

        if (scrollSentinel) list.appendChild(scrollSentinel);
    };

    const syncListSelection = () => {
        const list = modal.querySelector("[data-rel-list]");
        list.querySelectorAll("[data-rel-item-id]").forEach((div) => {
            const id = parseInt(div.dataset.relItemId);
            div.classList.toggle("is-selected", selectedIds.includes(id));
        });
    };

    const renderSelected = () => {
        const list = modal.querySelector("[data-rel-selected]");
        list.innerHTML = "";
        selectedIds.forEach((id) => {
            const item = allItems.find((i) => i.id === id);
            const title = item ? item.title : "#" + id;
            const div = document.createElement("div");
            div.className = "ce-relative-modal__selected-item";
            div.dataset.relId = id;
            div.innerHTML = `<span class="ce-relative-modal__selected-item-handle" data-rel-drag-handle>${svgGrip}</span><span class="ce-relative-modal__selected-item-title">${title}</span><button class="ce-relative-modal__selected-item-remove" data-rel-remove>${svgRemove}</button>`;
            div.querySelector("[data-rel-remove]").addEventListener("click", () => {
                selectedIds = selectedIds.filter((i) => i !== id);
                syncListSelection();
                renderSelected();
            });
            list.appendChild(div);
        });
    };

    const bindDnD = (list) => {
        let drag = null;

        const overlay = document.createElement("div");
        overlay.className = "ce-relative-modal__drag-overlay";
        overlay.style.cssText =
            "position:fixed;display:none;pointer-events:none;z-index:9999998;box-sizing:border-box;background:repeating-linear-gradient(45deg,rgba(79,70,229,.35),rgba(79,70,229,.35) 10px,rgba(79,70,229,.7) 6px,rgba(79,70,229,.35) 12px);border:1px solid #4f46e5;";
        document.body.appendChild(overlay);

        const showOverlay = (target) => {
            if (!target) {
                overlay.style.display = "none";
                return;
            }
            const r = target.getBoundingClientRect();
            overlay.style.cssText += `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;display:block;`;
        };

        const createGhost = (item) => {
            const r = item.getBoundingClientRect();
            const g = item.cloneNode(true);
            g.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none;z-index:9999999;opacity:0.85;filter:drop-shadow(0 6px 16px rgba(0,0,0,.35));box-sizing:border-box;`;
            document.body.appendChild(g);
            return g;
        };

        const itemAtPoint = (x, y) => {
            for (const it of [...list.querySelectorAll(".ce-relative-modal__selected-item")]) {
                if (it === drag?.item) continue;
                const r = it.getBoundingClientRect();
                if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return it;
            }
            return null;
        };

        const swapInList = (a, b) => {
            const aNext = a.nextSibling;
            const bNext = b.nextSibling;
            if (aNext === b) {
                list.insertBefore(b, a);
            } else if (bNext === a) {
                list.insertBefore(a, b);
            } else {
                list.insertBefore(a, bNext);
                list.insertBefore(b, aNext);
            }
        };

        document.addEventListener("pointerdown", (e) => {
            const handle = e.target.closest("[data-rel-drag-handle]");
            if (!handle) return;
            const item = handle.closest(".ce-relative-modal__selected-item");
            if (!item || !list.contains(item)) return;
            e.preventDefault();
            const r = item.getBoundingClientRect();
            drag = {
                item,
                ghost: createGhost(item),
                offsetX: e.clientX - r.left,
                offsetY: e.clientY - r.top,
                overTarget: null,
            };
            item.style.visibility = "hidden";
            showOverlay(item);
            document.documentElement.setPointerCapture(e.pointerId);
        });

        document.addEventListener("pointermove", (e) => {
            if (!drag) return;
            e.preventDefault();
            drag.ghost.style.left = e.clientX - drag.offsetX + "px";
            drag.ghost.style.top = e.clientY - drag.offsetY + "px";
            let target = itemAtPoint(e.clientX, e.clientY);
            if (!target) {
                const r = drag.item.getBoundingClientRect();
                if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) target = drag.item;
            }
            if (target !== drag.overTarget) {
                drag.overTarget = target;
                showOverlay(target === drag.item ? drag.item : target);
            }
        });

        document.addEventListener("pointerup", () => {
            if (!drag) return;
            drag.ghost.remove();
            overlay.style.display = "none";
            drag.item.style.visibility = "";
            if (drag.overTarget && drag.overTarget !== drag.item) {
                swapInList(drag.item, drag.overTarget);
            }
            selectedIds = [...list.querySelectorAll(".ce-relative-modal__selected-item")].map((i) => parseInt(i.dataset.relId));
            syncListSelection();
            drag = null;
        });

        document.addEventListener("pointercancel", () => {
            if (!drag) return;
            drag.ghost.remove();
            overlay.style.display = "none";
            drag.item.style.visibility = "";
            drag = null;
        });
    };

    window._ceOpenRelativeModal = open;
}

function openRelativeModal(payload, iframe) {
    window._ceOpenRelativeModal?.(payload, iframe);
}
