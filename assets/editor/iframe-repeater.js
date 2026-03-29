const ceRepeaterKey = (container) => "repeater_" + (container.dataset.ceRepeater || "0");

const ceRItems = (container) => [...container.children].filter((c) => !c.classList.contains("ce-item-bar") && !c.classList.contains("ce-drag-placeholder") && !c.dataset.ceRepeaterTemplate);

const ceSnapshotItem = (item) => {
    const snap = {
        _idx: item.dataset.ceIdx,
        _deleted: item.dataset.ceItemDeleted === "1",
        _cloned: item.dataset.ceItemCloned === "1",
    };
    if (snap._cloned) snap._source_idx = parseInt(item.dataset.ceSourceIdx ?? "0");
    item.querySelectorAll("[data-ce-field]").forEach((el) => {
        if (el.closest("[data-ce-repeater]") !== item.closest("[data-ce-repeater]")) return;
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
        snap[el.dataset.ceField] = { value, _deleted: el.dataset.ceDeleted === "1" };
    });
    item.querySelectorAll("[data-ce-repeater]").forEach((nested) => {
        snap[ceRepeaterKey(nested)] = { items: ceRItems(nested).map(ceSnapshotItem) };
    });
    return snap;
};

function ceApplyRepeaterFromSnap(container, data) {
    const saved = data?.items;
    if (!saved?.length) return;

    const tmplEl = container.querySelector(":scope > [data-ce-repeater-template]");
    if (!tmplEl) return;

    const items = ceRItems(container);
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
            if (el.closest("[data-ce-repeater]") !== node.closest("[data-ce-repeater]")) return;
            if (!el.dataset.ceDefault) el.dataset.ceDefault = ceGetRawDefault(el);
            ceApplyEntryToEl(el, snap[el.dataset.ceField]);
        });

        if (deleted) {
            node.dataset.ceItemDeleted = "1";
            node.style.opacity = "0.38";
        }

        container.appendChild(node);
    });
}

function ceApplyRepeaters(fields) {
    document.querySelectorAll("[data-ce-repeater]").forEach((container) => {
        if (container.closest("[data-ce-relative]")) return;
        if (container.closest("[data-ce-repeater-template]")) return;
        const key = ceRepeaterKey(container);
        const saved = fields[key]?.items;

        const tmplEl = container.querySelector(":scope > [data-ce-repeater-template]");
        if (!tmplEl) return;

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
                if (el.closest("[data-ce-repeater]") !== node.closest("[data-ce-repeater]")) return;
                if (!el.dataset.ceDefault) el.dataset.ceDefault = ceGetRawDefault(el);
                ceApplyEntryToEl(el, snap[el.dataset.ceField]);
            });

            node.querySelectorAll("[data-ce-repeater]").forEach((nested) => {
                const nestedKey = ceRepeaterKey(nested);
                const nestedData = snap[nestedKey] ?? fields[nestedKey];
                if (nestedData) ceApplyRepeaterFromSnap(nested, nestedData);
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

const _ceItemBar = (() => {
    const bar = document.createElement("div");
    bar.className = "ce-item-bar";
    bar.style.cssText = "display:none;position:fixed;";
    document.body.appendChild(bar);

    const inner = document.createElement("div");
    inner.className = "ce-item-bar-inner";
    bar.appendChild(inner);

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

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    const svgDelete = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2 3.5h10M5.5 3.5V2.5a.5.5 0 01.5-.5h2a.5.5 0 01.5.5v1M11.5 3.5l-.6 7.2a1 1 0 01-1 .8H4.1a1 1 0 01-1-.8L2.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const svgRestore = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2.5 4.5A4.5 4.5 0 1 1 2 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="2.5,1.5 2.5,4.5 5.5,4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    inner.append(handle, dupBtn, delBtn);

    let currentItem = null;
    let currentContainer = null;
    let currentSync = null;
    let focusedItem = null;
    let isOverBar = false;

    const position = () => {
        if (!currentItem) return;
        const r = currentItem.getBoundingClientRect();
        bar.style.top = r.top - bar.offsetHeight + "px";
        bar.style.left = r.left + "px";
    };

    const updateDelBtn = () => {
        if (!currentItem) return;
        const isCloned = currentItem.dataset.ceItemCloned === "1";
        const isDel = currentItem.dataset.ceItemDeleted === "1";
        delBtn.innerHTML = isDel ? svgRestore : svgDelete;
        delBtn.title = isCloned ? "Удалить" : isDel ? "Восстановить" : "Удалить";
        delBtn.classList.toggle("ce-item-delete--restore", !isCloned && isDel);
        delBtn.classList.toggle("ce-item-btn--delete", !isDel);
    };

    const show = (item, container, sync) => {
        if (currentContainer && currentContainer !== container && container.contains(currentContainer)) return;
        currentItem = item;
        currentContainer = container;
        currentSync = sync;
        updateDelBtn();
        bar.style.display = "flex";
        position();
    };

    const hide = () => {
        if (focusedItem) return;
        if (isOverBar) return;
        bar.style.display = "none";
        currentItem = null;
        currentContainer = null;
        currentSync = null;
    };

    const setFocused = (item) => {
        focusedItem = item;
    };

    bar.addEventListener("mouseenter", () => {
        isOverBar = true;
    });
    bar.addEventListener("mouseleave", () => {
        isOverBar = false;
        if (!focusedItem) hide();
    });

    dupBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!currentItem || !currentContainer || !currentSync) return;
        const item = currentItem;
        const container = currentContainer;
        const sync = currentSync;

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
        sync(container);
    });

    delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!currentItem || !currentContainer || !currentSync) return;
        const item = currentItem;
        const container = currentContainer;
        const sync = currentSync;

        const isDel = item.dataset.ceItemDeleted === "1";
        if (isDel) {
            delete item.dataset.ceItemDeleted;
            item.style.opacity = "";
            updateDelBtn();
            sync(container);
            return;
        }
        const visible = ceRItems(container).filter((it) => it.dataset.ceItemDeleted !== "1");
        if (visible.length <= 1) {
            item.dataset.ceItemDeleted = "1";
            item.style.opacity = "0.38";
            updateDelBtn();
            sync(container);
            return;
        }
        bar.style.display = "none";
        currentItem = null;
        item.remove();
        sync(container);
    });

    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);

    return {
        show,
        hide,
        setFocused,
        handle,
        get currentItem() {
            return currentItem;
        },
        get el() {
            return bar;
        },
    };
})();

let _ceDrag = null;

const _ceDragOverlay = document.createElement("div");
_ceDragOverlay.className = "ce-drag-placeholder";
document.body.appendChild(_ceDragOverlay);

const _ceShowDragOverlay = (target) => {
    if (!target) {
        _ceDragOverlay.style.display = "none";
        return;
    }
    const r = target.getBoundingClientRect();
    _ceDragOverlay.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;display:block`;
};

const ceGetDirectItem = (el, container) => {
    let node = el;
    while (node && node !== document.body) {
        if (node.dataset.ceRepeaterTemplate !== undefined && node.parentElement === container) return node;
        node = node.parentElement;
    }
    return null;
};

const ceGetDeepestItem = (target) => {
    let node = target;
    while (node && node !== document.body) {
        if (node.dataset.ceRepeaterTemplate !== undefined) {
            const container = node.parentElement;
            if (container?.dataset.ceRepeater !== undefined && !container.closest("[data-ce-relative]")) {
                return { item: node, container };
            }
        }
        node = node.parentElement;
    }
    return null;
};

function ceBindRepeaters(fields, send, syncRepeaterFn) {
    const makeSyncFn = (container) => (c) => {
        syncRepeaterFn(c);
        ceUpdateIndexes(c);
    };

    document.querySelectorAll("[data-ce-repeater]").forEach((container) => {
        if (container.closest("[data-ce-relative]")) return;
        if (container.closest("[data-ce-repeater-template]")) return;
        container._ceSyncRepeater = makeSyncFn(container);
        ceRItems(container).forEach((item, idx) => {
            if (!item.dataset.ceItemCloned) item.dataset.ceIdx = String(idx);
        });
        ceUpdateIndexes(container);
    });

    document.addEventListener("mouseover", (e) => {
        if (document._ceFocusedRepeaterItem) return;
        const hit = ceGetDeepestItem(e.target);
        if (!hit) return;
        _ceItemBar.show(hit.item, hit.container, makeSyncFn(hit.container));
    });

    document.addEventListener("mouseout", (e) => {
        if (document._ceFocusedRepeaterItem) return;
        const hit = ceGetDeepestItem(e.target);
        if (!hit) return;
        if (hit.item.contains(e.relatedTarget)) return;
        if (_ceItemBar.el.contains(e.relatedTarget) || e.relatedTarget === _ceItemBar.el) return;
        _ceItemBar.hide();
    });

    document.addEventListener("focusin", (e) => {
        const hit = ceGetDeepestItem(e.target);
        if (!hit) return;
        _ceItemBar.setFocused(hit.item);
        document._ceFocusedRepeaterItem = hit.item;
        _ceItemBar.show(hit.item, hit.container, makeSyncFn(hit.container));
    });

    document.addEventListener("focusout", (e) => {
        const hit = ceGetDeepestItem(e.target);
        if (!hit) return;
        if (hit.item.contains(e.relatedTarget)) return;
        _ceItemBar.setFocused(null);
        document._ceFocusedRepeaterItem = null;
        if (!hit.item.matches(":hover")) _ceItemBar.hide();
    });

    document.addEventListener("pointerdown", (e) => {
        if (!e.target.closest("[data-ce-drag-handle]")) return;
        const srcItem = _ceItemBar.currentItem;
        if (!srcItem) return;
        const container = srcItem.parentElement;
        if (!container || container.dataset.ceRepeater === undefined) return;
        if (_ceDrag) return;

        e.preventDefault();
        const r = srcItem.getBoundingClientRect();

        const ghost = srcItem.cloneNode(true);
        ghost.className += " ce-drag-ghost";
        ghost.style.cssText = `position:fixed;width:${r.width}px;height:${r.height}px;left:${r.left}px;top:${r.top}px;margin:0;transition:none;z-index:9999`;
        document.body.appendChild(ghost);

        _ceDrag = { srcItem, container, ghost, offsetX: e.clientX - r.left, offsetY: e.clientY - r.top, overTarget: srcItem };
        srcItem.style.opacity = "0";
        _ceShowDragOverlay(srcItem);
        document.documentElement.setPointerCapture(e.pointerId);
    });

    document.addEventListener("pointermove", (e) => {
        if (!_ceDrag) return;
        e.preventDefault();

        _ceDrag.ghost.style.left = e.clientX - _ceDrag.offsetX + "px";
        _ceDrag.ghost.style.top = e.clientY - _ceDrag.offsetY + "px";

        _ceDrag.ghost.style.display = "none";
        const el = document.elementFromPoint(e.clientX, e.clientY);
        _ceDrag.ghost.style.display = "";

        const resolved = ceGetDirectItem(el, _ceDrag.container);
        if (resolved !== _ceDrag.overTarget) {
            _ceDrag.overTarget = resolved;
            _ceShowDragOverlay(resolved);
        }
    });

    document.addEventListener("pointerup", () => {
        if (!_ceDrag) return;

        _ceDrag.ghost.remove();
        _ceDragOverlay.style.display = "none";
        _ceDrag.srcItem.style.opacity = "";

        if (_ceDrag.overTarget && _ceDrag.overTarget !== _ceDrag.srcItem) {
            const a = _ceDrag.srcItem;
            const b = _ceDrag.overTarget;
            const c = _ceDrag.container;
            const aNext = a.nextSibling;
            const bNext = b.nextSibling;
            if (aNext === b) {
                c.insertBefore(b, a);
            } else if (bNext === a) {
                c.insertBefore(a, b);
            } else {
                c.insertBefore(a, bNext);
                c.insertBefore(b, aNext);
            }
        }

        syncRepeaterFn(_ceDrag.container);
        ceUpdateIndexes(_ceDrag.container);
        _ceDrag = null;
    });

    document.addEventListener("pointercancel", () => {
        if (!_ceDrag) return;
        _ceDrag.ghost.remove();
        _ceDragOverlay.style.display = "none";
        _ceDrag.srcItem.style.opacity = "";
        _ceDrag = null;
    });
}

