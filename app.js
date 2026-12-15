(() => {
  "use strict";

  const STORAGE_KEY = "todo-app:tasks:v1";
  const MAX_LENGTH = 200;

  const $ = (id) => document.getElementById(id);
  const els = {
    form: $("add-form"), input: $("new-task"), error: $("form-error"), list: $("list"),
    empty: $("empty"), count: $("count"), clear: $("clear-done"), announce: $("announce"),
    filters: document.querySelectorAll("[data-filter]"), today: $("today"),
  };

  let tasks = load();
  let filter = "all";
  let editingId = null;

  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(data)
        ? data.filter((t) => t && typeof t.id === "string" && typeof t.text === "string").map((t) => ({ id: t.id, text: t.text, done: !!t.done }))
        : [];
    } catch {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      say("Could not save: browser storage is unavailable, so tasks will be lost when you close this tab.");
    }
  }

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const say = (message) => { els.announce.textContent = ""; setTimeout(() => (els.announce.textContent = message), 30); };

  function visible() {
    return tasks.filter((t) => (filter === "active" ? !t.done : filter === "done" ? t.done : true));
  }

  function render() {
    const shown = visible();
    els.list.replaceChildren(...shown.map(renderItem));

    const left = tasks.filter((t) => !t.done).length;
    els.count.textContent = tasks.length ? `${left} ${left === 1 ? "task" : "tasks"} left` : "";
    els.clear.disabled = !tasks.some((t) => t.done);

    const messages = {
      all: "Nothing here yet. Add your first task above.",
      active: "No active tasks. Nice work!",
      done: "No completed tasks yet.",
    };
    els.empty.hidden = shown.length > 0;
    els.empty.textContent = messages[filter];
    els.filters.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === filter)));
  }

  function renderItem(task) {
    const li = document.createElement("li");
    li.className = "item" + (task.done ? " done" : "");
    li.dataset.id = task.id;

    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = task.done;
    box.id = "t-" + task.id;
    box.setAttribute("aria-label", `Mark "${task.text}" as ${task.done ? "not done" : "done"}`);
    li.append(box);

    if (editingId === task.id) {
      const edit = document.createElement("input");
      edit.type = "text";
      edit.className = "edit-input";
      edit.value = task.text;
      edit.maxLength = MAX_LENGTH;
      edit.setAttribute("aria-label", "Edit task");
      edit.dataset.edit = "";
      li.append(edit, button("Save", "icon save", `Save changes to "${task.text}"`), button("Cancel", "icon cancel", "Cancel editing"));
      queueMicrotask(() => { edit.focus(); edit.select(); });
    } else {
      const label = document.createElement("label");
      label.htmlFor = box.id;
      label.textContent = task.text;
      li.append(label, button("Edit", "icon edit", `Edit "${task.text}"`), button("✕", "icon delete", `Delete "${task.text}"`));
    }
    return li;
  }

  function button(text, className, label) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = className;
    b.textContent = text;
    b.setAttribute("aria-label", label);
    return b;
  }

  function clean(value) {
    return value.replace(/\s+/g, " ").trim();
  }

  // Add
  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = clean(els.input.value);
    if (!text) {
      els.error.textContent = "Type a task first.";
      els.input.setAttribute("aria-invalid", "true");
      els.input.focus();
      return;
    }
    els.error.textContent = "";
    els.input.removeAttribute("aria-invalid");
    tasks.unshift({ id: uid(), text, done: false });
    els.input.value = "";
    if (filter === "done") filter = "all";
    save();
    render();
    say(`Added: ${text}`);
  });
  els.input.addEventListener("input", () => { els.error.textContent = ""; els.input.removeAttribute("aria-invalid"); });

  // Check / edit / delete (one delegated listener)
  els.list.addEventListener("click", (event) => {
    const target = event.target;
    const li = target.closest(".item");
    if (!li) return;
    const task = tasks.find((t) => t.id === li.dataset.id);
    if (!task) return;

    if (target.matches('input[type="checkbox"]')) {
      task.done = target.checked;
      save(); render(); say(`${task.text} marked ${task.done ? "done" : "not done"}`);
    } else if (target.closest(".edit")) {
      editingId = task.id; render();
    } else if (target.closest(".cancel")) {
      editingId = null; render();
    } else if (target.closest(".save")) {
      commitEdit(li, task);
    } else if (target.closest(".delete")) {
      const next = li.nextElementSibling || li.previousElementSibling;
      tasks = tasks.filter((t) => t.id !== task.id);
      save(); render(); say(`Deleted: ${task.text}`);
      (next ? els.list.querySelector(`[data-id="${next.dataset.id}"] input`) : els.input)?.focus();
    }
  });

  els.list.addEventListener("keydown", (event) => {
    if (!event.target.matches("[data-edit]")) return;
    const li = event.target.closest(".item");
    const task = tasks.find((t) => t.id === li.dataset.id);
    if (event.key === "Enter") { event.preventDefault(); commitEdit(li, task); }
    if (event.key === "Escape") { editingId = null; render(); els.list.querySelector(`[data-id="${task.id}"] .edit`)?.focus(); }
  });

  function commitEdit(li, task) {
    const text = clean(li.querySelector("[data-edit]").value);
    if (!text) { say("A task can't be empty. Delete it instead, or keep editing."); li.querySelector("[data-edit]").focus(); return; }
    task.text = text;
    editingId = null;
    save(); render(); say("Task updated");
    els.list.querySelector(`[data-id="${task.id}"] .edit`)?.focus();
  }

  // Filters and clear
  els.filters.forEach((b) => b.addEventListener("click", () => { filter = b.dataset.filter; editingId = null; render(); }));
  els.clear.addEventListener("click", () => {
    const n = tasks.filter((t) => t.done).length;
    tasks = tasks.filter((t) => !t.done);
    save(); render(); say(`Cleared ${n} completed ${n === 1 ? "task" : "tasks"}`);
  });

  // Keep several open tabs in sync.
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) { tasks = load(); editingId = null; render(); }
  });

  els.today.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  render();
})();
