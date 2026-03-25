const svgEdit = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5a1.414 1.414 0 012 2L5 13H3v-2L11.5 2.5z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function ceBindRelatives(fields, send, ajaxUrl, nonce) {
    const relativeProtos = new Map();

    const updateWrapperState = (container, hasItems) => {
        const wrapper = container._ceWrapper;
        if (wrapper) wrapper.classList.toggle("has-items", hasItems);
    };

    const stripEditorAttrs = (node) => {
        const attrs = ["data-ce-field", "data-ce-relative-field", "data-ce-default", "data-ce-ignore", "data-ce-section"];
        node.querySelectorAll(attrs.map((a) => "[" + a + "]").join(",")).forEach((el) => {
            attrs.forEach((a) => el.removeAttribute(a));
        });
    };

    const applyRelativeDataToNode = (node, data) => {
        node.querySelectorAll("[data-ce-field]").forEach((el) => {
            const key = el.dataset.ceField;
            const entry = data[key];
            if (!entry) return;
            ceApplyEntryToEl(el, entry);
        });

        node.querySelectorAll("ce-repeater").forEach((repeater) => {
            const repKey = ceRepeaterKey(repeater);
            const saved = data[repKey]?.items;
            if (!saved?.length) return;

            const orig = [...repeater.childNodes].filter((c) => c.nodeType === 1);
            if (!orig.length) return;

            orig.forEach((c) => c.remove());

            saved.forEach((snap) => {
                if (snap._deleted) return;
                const srcIdx = snap._cloned ? (snap._source_idx ?? 0) : parseInt(snap._idx ?? "0");
                const proto = orig[Math.min(srcIdx, orig.length - 1)] ?? orig[0];
                const node = proto.cloneNode(true);
                node.dataset.ceIdx = snap._idx;
                node.querySelectorAll("[data-ce-field]").forEach((el) => {
                    const entry = snap[el.dataset.ceField];
                    if (entry) ceApplyEntryToEl(el, entry);
                });
                stripEditorAttrs(node);
                repeater.appendChild(node);
            });
        });
    };

    const fetchAndApply = (ids, contentTarget, tabsZone = null) => {
        if (!ids?.length || !ajaxUrl || !nonce) return;
        const params = new URLSearchParams({ action: "ce_get_relative_data", nonce });
        ids.forEach((id) => params.append("ids[]", id));
        fetch(`${ajaxUrl}?${params}`)
            .then((r) => r.json())
            .then((res) => {
                if (!res.success) return;
                const dataMap = res.data;

                // Применяем данные к контенту
                [...contentTarget.children]
                    .filter((c) => c.dataset.ceRelId)
                    .forEach((node) => {
                        const postId = node.dataset.ceRelId;
                        const data = dataMap[postId];
                        if (data) applyRelativeDataToNode(node, data);
                        node.querySelectorAll("ce-repeater").forEach((rep) => ceUpdateIndexes(rep));
                        stripEditorAttrs(node);
                    });

                // Подставляем названия в табы
                if (tabsZone) {
                    [...tabsZone.children]
                        .filter((c) => c.dataset.ceRelId)
                        .forEach((tab) => {
                            const postId = tab.dataset.ceRelId;
                            const data = dataMap[postId];
                            if (data?._title) {
                                tab.textContent = data._title;
                            }
                        });
                }

                send("resize", { height: document.documentElement.scrollHeight });
            });
    };

    const renderRelative = (container, ids) => {
        const relId = container.getAttribute("id") || "";
        const wrapper = container._ceWrapper;

        const tabsZone = container.querySelector("ce-relative-tabs");
        const containerZone = container.querySelector("ce-relative-container");

        // Очищаем контент (tabsZone очищаем отдельно, темплейты оставляем)
        if (tabsZone) {
            [...tabsZone.children]
                .filter((c) => c.tagName.toLowerCase() !== "ce-relative-template")
                .forEach((c) => c.remove());
        }
        const contentTarget = containerZone ?? container;
        [...contentTarget.children]
            .filter((c) => ![
                "ce-relative-template",
                "ce-relative-tabs",
                "ce-relative-container"
            ].includes(c.tagName.toLowerCase()) && !c.classList.contains("ce-relative-edit-overlay"))
            .forEach((c) => c.remove());

        const contentProto = relativeProtos.get(relId);
        const tabsProto = tabsZone
            ? ([...tabsZone.querySelector("ce-relative-template")?.children || []])[0]?.cloneNode(true) || null
            : null;

        if (!ids?.length || !contentProto) {
            updateWrapperState(container, false);
            return;
        }

        ids.forEach((id) => {
            // Рендерим контент
            const node = contentProto.cloneNode(true);
            node.dataset.ceRelId = id;
            contentTarget.appendChild(node);

            // Рендерим таб если есть зона табов
            if (tabsZone && tabsProto) {
                const tab = tabsProto.cloneNode(true);
                tab.dataset.ceRelId = id;
                tabsZone.appendChild(tab);
            }
        });

        updateWrapperState(container, true);

        // Применяем active class по data-ce-active-index / data-ce-active-class
        const applyActiveClass = (zone, nodes) => {
            if (!zone) return;
            const idx = parseInt(zone.getAttribute("data-ce-active-index") ?? "");
            const cls = zone.getAttribute("data-ce-active-class");
            if (isNaN(idx) || !cls) return;
            const target = nodes[idx];
            if (target) target.classList.add(cls);
        };

        const tabNodes = tabsZone ? [...tabsZone.children].filter((c) => c.dataset.ceRelId) : [];
        const contentNodes = [...contentTarget.children].filter((c) => c.dataset.ceRelId);
        applyActiveClass(tabsZone, tabNodes);
        applyActiveClass(containerZone, contentNodes);

        fetchAndApply(ids, contentTarget, tabsZone);
    };

    document.querySelectorAll("ce-relative").forEach((container) => {
        const postType = container.getAttribute("data-ce-post-type") || "";
        const relId = container.getAttribute("id") || "";
        const relKey = "relative_" + relId;
        const currentIds = fields[relKey]?.ids || [];

        // Прототип контента — ищем внутри ce-relative-container если есть, иначе прямо в ce-relative
        const containerZoneEl = container.querySelector("ce-relative-container");
        const tmplScope = containerZoneEl ?? container;
        const tmplEl = tmplScope.querySelector(":scope > ce-relative-template");
        if (tmplEl) {
            const protoChild = [...tmplEl.children][0] || null;
            if (protoChild) relativeProtos.set(relId, protoChild.cloneNode(true));
        }

        const wrapper = container.parentElement;
        container._ceWrapper = wrapper;

        // Ближайший родитель ce-relative-container, пропуская ce-repeater
        const relativeContainer = container.querySelector("ce-relative-container");
        let positionAnchor = relativeContainer?.parentElement;
        while (positionAnchor && ["ce-repeater", "ce-relative"].includes(positionAnchor.tagName.toLowerCase())) {
            positionAnchor = positionAnchor.parentElement;
        }
        if (positionAnchor) positionAnchor.style.position = "relative";

        // Overlay вставляем рядом с ce-relative-container внутри ce-relative
        const containerZoneEl2 = container.querySelector("ce-relative-container");
        const overlay = document.createElement("div");
        overlay.className = "ce-relative-edit-overlay";
        const btn = document.createElement("button");
        btn.className = "ce-relative-edit-btn";
        btn.innerHTML = svgEdit + " Выбрать";
        overlay.appendChild(btn);
        containerZoneEl2?.insertAdjacentElement("afterend", overlay);

        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            send("open-relative-modal", { relativeId: relId, postType, currentIds: fields[relKey]?.ids || [] });
        });

        const emptyState = document.createElement("div");
        emptyState.className = "ce-relative-empty-state";
        emptyState.innerHTML = svgEdit + " Выбрать записи";
        emptyState.addEventListener("click", () => {
            send("open-relative-modal", { relativeId: relId, postType, currentIds: fields[relKey]?.ids || [] });
        });
        container._ceEmptyState = emptyState;

        if (currentIds.length > 0) {
            container._ceHasItems = true;
            renderRelative(container, currentIds);
        } else {
            container._ceHasItems = false;
            container.appendChild(emptyState);
        }

        container._ceRenderRelative = (ids) => {
            fields[relKey] = { ids };
            if (!ids?.length) {
                container._ceHasItems = false;
                [...container.children].filter((c) => c.tagName.toLowerCase() !== "ce-relative-template").forEach((c) => c.remove());
                container.appendChild(emptyState);
            } else {
                container._ceHasItems = true;
                emptyState.remove();
                renderRelative(container, ids);
            }
        };
    });
}
