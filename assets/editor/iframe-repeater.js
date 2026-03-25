const ceRepeaterKey = (container) => "repeater_" + (container.getAttribute("id") || "0");

const ceRItems = (container) => [...container.children].filter((c) => !c.classList.contains("ce-item-bar") && !c.classList.contains("ce-drag-placeholder"));

const ceSnapshotItem = (item) => {
    const snap = {
        _idx: item.dataset.ceIdx,
        _deleted: item.dataset.ceItemDeleted === "1",
        _cloned: item.dataset.ceItemCloned === "1",
    };
    if (snap._cloned) snap._source_idx = parseInt(item.dataset.ceSourceIdx ?? "0");
    item.querySelectorAll("[data-ce-field]").forEach((el) => {
        const type = ceFieldType(el);
        if (!type) return;
        let value;
        if (type === "image") {
            value = el.src || el.dataset.ceDefault || "";
        } else if (type === "link") {
            const textSource = el.querySelector("*") || el;
            value = { text: textSource.textContent.trim(), href: el.dataset.ceHref || "", target: el.dataset.ceTarget || "" };
        } else {
            value = el.textContent.trim() || el.dataset.ceDefault || "";
        }
        snap[el.dataset.ceField] = { value, _deleted: el.dataset.ceDeleted === "1" };
    });
    return snap;
};

function ceApplyRepeaters(fields) {
    document.querySelectorAll("ce-repeater").forEach((container) => {
        if (container.closest("ce-relative")) return;
        const key = ceRepeaterKey(container);
        const saved = fields[key]?.items;
        const items = ceRItems(container);

        if (!saved?.length) {
            items.forEach((item, idx) => {
                item.dataset.ceIdx = String(idx);
            });
            return;
        }

        const origNodes = items.map((item) => item.cloneNode(true));
        items.forEach((item) => item.remove());

        saved.forEach((snap) => {
            const cloned = snap._cloned;
            const deleted = snap._deleted;
            if (cloned && deleted) return;

            let node;
            if (cloned) {
                const srcIdx = snap._source_idx ?? 0;
                const proto = origNodes[Math.min(srcIdx, origNodes.length - 1)] ?? origNodes[0];
                if (!proto) return;
                node = proto.cloneNode(true);
                node.dataset.ceIdx = snap._idx;
                node.dataset.ceItemCloned = "1";
                node.dataset.ceSourceIdx = srcIdx;
            } else {
                const idx = parseInt(snap._idx ?? "0");
                node = (origNodes[idx] ?? origNodes[0]).cloneNode(true);
                node.dataset.ceIdx = snap._idx;
            }

            node.querySelectorAll("[data-ce-field]").forEach((el) => {
                if (!el.dataset.ceDefault) el.dataset.ceDefault = ceGetRawDefault(el);
                ceApplyEntryToEl(el, snap[el.dataset.ceField]);
            });

            if (deleted) {
                node.dataset.ceItemDeleted = "1";
                node.style.opacity = "0.38";
            }

            container.appendChild(node);
        });
    });
}

function ceUpdateIndexes(container) {
    ceRItems(container).forEach((item, i) => {
        item.querySelectorAll("[data-ce-index]").forEach((el) => {
            el.textContent = i + 1;
        });
    });
}

function ceBindItemFields(item, container, fields, send, syncRepeater) {
    ceDisableLinks(item);
    item.querySelectorAll("img").forEach((img) => {
        img.style.pointerEvents = "all";
    });

    container._ceSyncRepeater = syncRepeater;

    item.querySelectorAll("[data-ce-field]").forEach((el) => {
        if (!el.dataset.ceDefault) el.dataset.ceDefault = ceGetRawDefault(el);
        const type = ceFieldType(el);
        if (!type) return;

        if (type === "text") {
            el.contentEditable = "false";
            el.spellcheck = false;

            el.addEventListener("mousedown", (e) => {
                e.stopPropagation();
                el.contentEditable = "true";
                setTimeout(() => el.focus(), 0);
            });
            el.addEventListener("focus", () => {
                if (!el._ceNaturalMinH) el._ceNaturalMinH = getComputedStyle(el).lineHeight || "1.2em";
                el.style.minHeight = el._ceNaturalMinH;
                el.style.width = el.style.width || "100%";
            });
            el.addEventListener("blur", () => {
                el.style.minHeight = "";
            });
        }

        if (type === "image") {
            el.style.cursor = "pointer";
            el.style.pointerEvents = "all";
            el.title = "Нажмите, чтобы изменить изображение";
            el.addEventListener("dblclick", (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (el.dataset.ceDeleted === "1") {
                    el.src = el.dataset.ceDefault || "";
                    delete el.dataset.ceDeleted;
                } else {
                    el.dataset.ceDeleted = "1";
                }
                syncRepeater(container);
            });
        }
    });
}

function ceAddItemControls(item, container, fields, send, syncRepeater) {
    const isCloned = item.dataset.ceItemCloned === "1";
    const bar = document.createElement("div");
    bar.className = "ce-item-bar";
    document.body.appendChild(bar);

    let hideTimer = null;
    let itemFocused = false;

    const positionBar = () => {
        const r = item.getBoundingClientRect();
        bar.style.top = r.top - bar.offsetHeight - 8 + "px";
        bar.style.left = r.left + "px";
    };

    const showBar = () => {
        ceRItems(container).forEach((sibling) => {
            if (sibling === item || sibling._ceFocused) return;
            if (sibling._ceBar) {
                clearTimeout(sibling._ceHideTimer);
                sibling._ceBar.style.display = "none";
            }
        });
        clearTimeout(hideTimer);
        bar.style.display = "flex";
        positionBar();
    };
    const hideBar = () => {
        if (itemFocused) return;
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            bar.style.display = "none";
        }, 200);
        item._ceHideTimer = hideTimer;
    };

    bar._ceItem = item;
    item._ceBar = bar;
    item._ceHideTimer = null;

    item.addEventListener("mouseenter", showBar);
    item.addEventListener("mouseleave", hideBar);
    bar.addEventListener("mouseenter", showBar);
    bar.addEventListener("mouseleave", hideBar);

    item.addEventListener("focusin", () => {
        itemFocused = true;
        item._ceFocused = true;
        ceRItems(container).forEach((sibling) => {
            if (sibling === item) return;
            if (sibling._ceBar) {
                clearTimeout(sibling._ceHideTimer);
                sibling._ceBar.style.display = "none";
                sibling._ceFocused = false;
            }
        });
        clearTimeout(hideTimer);
        bar.style.display = "flex";
        positionBar();
    });
    item.addEventListener("focusout", (e) => {
        if (item.contains(e.relatedTarget)) return;
        itemFocused = false;
        item._ceFocused = false;
        if (!item.matches(":hover")) hideBar();
    });

    const handle = document.createElement("span");
    handle.className = "ce-drag-handle";
    handle.title = "Перетащить";
    handle.dataset.ceDragHandle = "1";
    handle.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="4" cy="2.5" r="1.2" fill="currentColor"/><circle cx="10" cy="2.5" r="1.2" fill="currentColor"/><circle cx="4" cy="7" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="4" cy="11.5" r="1.2" fill="currentColor"/><circle cx="10" cy="11.5" r="1.2" fill="currentColor"/></svg>`;

    const dupBtn = document.createElement("button");
    dupBtn.type = "button";
    dupBtn.title = "Дублировать";
    dupBtn.className = "ce-item-btn--duplicate";
    dupBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="4" y="1" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M1 5v7a1 1 0 001 1h7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    dupBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const snap = ceSnapshotItem(item);
        const clone = item.cloneNode(true);
        clone.dataset.ceIdx = "clone_" + Date.now() + "_" + Math.floor(Math.random() * 9999);
        clone.dataset.ceItemCloned = "1";
        clone.dataset.ceSourceIdx = parseInt(item.dataset.ceIdx ?? "0");
        delete clone.dataset.ceItemDeleted;
        clone.style.opacity = "";
        clone.querySelectorAll("[data-ce-field]").forEach((el) => {
            const entry = snap[el.dataset.ceField];
            if (entry) ceApplyEntryToEl(el, { ...entry, _deleted: false });
            delete el.dataset.ceDeleted;
        });
        item.after(clone);
        ceBindItemFields(clone, container, fields, send, syncRepeater);
        ceAddItemControls(clone, container, fields, send, syncRepeater);
        syncRepeater(container);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    const svgDelete = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2 3.5h10M5.5 3.5V2.5a.5.5 0 01.5-.5h2a.5.5 0 01.5.5v1M11.5 3.5l-.6 7.2a1 1 0 01-1 .8H4.1a1 1 0 01-1-.8L2.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const svgRestore = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2.5 4.5A4.5 4.5 0 1 1 2 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="2.5,1.5 2.5,4.5 5.5,4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    const refreshDelBtn = () => {
        const isDel = item.dataset.ceItemDeleted === "1";
        delBtn.innerHTML = isDel ? svgRestore : svgDelete;
        delBtn.title = isCloned ? "Удалить" : isDel ? "Восстановить" : "Удалить";
        delBtn.classList.toggle("ce-item-delete--restore", !isCloned && isDel);
        delBtn.classList.toggle("ce-item-btn--delete", !isDel);
        if (isDel) bar.style.display = "flex";
    };
    refreshDelBtn();

    delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const isDel = item.dataset.ceItemDeleted === "1";
        if (isDel) {
            delete item.dataset.ceItemDeleted;
            item.style.opacity = "";
            refreshDelBtn();
            syncRepeater(container);
            return;
        }
        const visible = ceRItems(container).filter((it) => it.dataset.ceItemDeleted !== "1");
        if (visible.length <= 1) {
            item.dataset.ceItemDeleted = "1";
            item.style.opacity = "0.38";
            refreshDelBtn();
            syncRepeater(container);
            return;
        }
        bar.remove();
        item.remove();
        syncRepeater(container);
    });

    bar.append(handle, dupBtn, delBtn);

    if (item.dataset.ceItemDeleted === "1") item.style.opacity = "0.38";
}

function ceBindRepeater(container, fields, send, syncRepeaterFn) {
    const syncWithIndex = (c) => {
        syncRepeaterFn(c);
        ceUpdateIndexes(c);
    };

    ceRItems(container).forEach((item, idx) => {
        if (!item.dataset.ceItemCloned) item.dataset.ceIdx = String(idx);
        ceBindItemFields(item, container, fields, send, syncWithIndex);
        ceAddItemControls(item, container, fields, send, syncWithIndex);
    });

    ceUpdateIndexes(container);

    let drag = null;

    const overlay = document.createElement("div");
    overlay.className = "ce-drag-placeholder";
    document.body.appendChild(overlay);

    const showOverlay = (target) => {
        if (!target) {
            overlay.style.display = "none";
            return;
        }
        const r = target.getBoundingClientRect();
        overlay.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;display:block`;
    };

    const createGhost = (item) => {
        const r = item.getBoundingClientRect();
        const g = item.cloneNode(true);
        g.className += " ce-drag-ghost";
        g.style.cssText = `position:fixed;width:${r.width}px;height:${r.height}px;left:${r.left}px;top:${r.top}px;margin:0;transition:none`;
        document.body.appendChild(g);
        return g;
    };

    const itemAtPoint = (x, y) => {
        for (const item of ceRItems(container)) {
            if (item === drag?.srcItem) continue;
            const r = item.getBoundingClientRect();
            if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return item;
        }
        return null;
    };

    const swapInDOM = (a, b) => {
        const aNext = a.nextSibling;
        const bNext = b.nextSibling;
        if (aNext === b) {
            container.insertBefore(b, a);
        } else if (bNext === a) {
            container.insertBefore(a, b);
        } else {
            container.insertBefore(a, bNext);
            container.insertBefore(b, aNext);
        }
    };

    document.addEventListener("pointerdown", (e) => {
        const handle = e.target.closest("[data-ce-drag-handle]");
        if (!handle) return;
        const barEl = handle.closest(".ce-item-bar");
        const srcItem = barEl?._ceItem;
        if (!srcItem || !ceRItems(container).includes(srcItem)) return;
        e.preventDefault();
        const r = srcItem.getBoundingClientRect();
        drag = { srcItem, ghost: createGhost(srcItem), offsetX: e.clientX - r.left, offsetY: e.clientY - r.top, overTarget: null };
        srcItem.style.visibility = "hidden";
        showOverlay(srcItem);
        document.documentElement.setPointerCapture(e.pointerId);
    });

    document.addEventListener("pointermove", (e) => {
        if (!drag) return;
        e.preventDefault();
        drag.ghost.style.left = e.clientX - drag.offsetX + "px";
        drag.ghost.style.top = e.clientY - drag.offsetY + "px";
        let target = itemAtPoint(e.clientX, e.clientY);
        if (!target) {
            const r = drag.srcItem.getBoundingClientRect();
            if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) target = drag.srcItem;
        }
        if (target !== drag.overTarget) {
            drag.overTarget = target;
            showOverlay(target === drag.srcItem ? drag.srcItem : target);
        }
    });

    document.addEventListener("pointerup", () => {
        if (!drag) return;
        drag.ghost.remove();
        overlay.style.display = "none";
        drag.srcItem.style.visibility = "";
        if (drag.overTarget && drag.overTarget !== drag.srcItem) swapInDOM(drag.srcItem, drag.overTarget);
        syncRepeaterFn(container);
        ceUpdateIndexes(container);
        drag = null;
    });

    document.addEventListener("pointercancel", () => {
        if (!drag) return;
        drag.ghost.remove();
        overlay.style.display = "none";
        drag.srcItem.style.visibility = "";
        drag = null;
    });
}
