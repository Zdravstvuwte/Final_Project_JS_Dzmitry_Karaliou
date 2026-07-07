const API_URL = "https://69d629d41c120e733ccdc1c9.mockapi.io/api/task";
const COLORS = ["#2563eb", "#16a34a", "#f97316", "#8b5cf6", "#e11d48", "#0891b2"];

// Иконки кнопок (вынесены, чтобы шаблоны задач оставались читаемыми)
const EDIT_ICON = `<svg viewBox="0 0 24 24" fill="none"><path d="M4 20h4l10-10-4-4L4 16v4z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M13.5 6.5l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const DELETE_ICON = `<svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M10 7V5h4v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// Состояние приложения
let tasks = [];
let view = "list"; // "list" | "calendar"
let filter = "all"; // "all" | "active" | "completed"
let calFilter = "all"; // "all" | "active"
let month = new Date(); // отображаемый месяц календаря
let editId = null;
let deleteId = null;

// Короткая ссылка на элемент по CSS-селектору
const $ = (selector) => document.querySelector(selector);

start();

async function start() {
  $("#todayLabel").textContent = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  $("#taskDate").value = iso(new Date());

  tasks = JSON.parse(localStorage.getItem("tasks")) || [];

  // Первичное наполнение из API (только один раз)
  if (!localStorage.getItem("seeded")) {
    tasks = await loadFromApi();
    localStorage.setItem("seeded", "1");
    save();
  }

  addEventHandlers();
  render();
}

// ---------- Данные ----------

function save() {
  localStorage.setItem("tasks", JSON.stringify(tasks));
}

async function loadFromApi() {
  try {
    const response = await fetch(API_URL);
    const data = await response.json();
    return data.map((item, i) => ({
      id: String(item.id),
      task: item.task || "Task",
      completed: Boolean(item.completed),
      dueDate: iso(new Date(item.createdAt)),
      color: COLORS[i % COLORS.length],
    }));
  } catch (error) {
    return []; // если API недоступно — начинаем с пустого списка
  }
}

function find(id) {
  return tasks.find((t) => t.id === id);
}

function addTask(text, date) {
  tasks.unshift({
    id: String(Date.now()),
    task: text,
    completed: false,
    dueDate: date,
    color: COLORS[tasks.length % COLORS.length],
  });
  save();
  render();
}

function toggleTask(id) {
  find(id).completed = !find(id).completed;
  save();
  render();
}

function editTask(id, text) {
  find(id).task = text;
  save();
  render();
}

function deleteTask(id) {
  tasks = tasks.filter((t) => t.id !== id);
  save();
  render();
}

// ---------- Отрисовка ----------

function render() {
  $("#taskCount").textContent = tasks.length + " tasks total";

  const isList = view === "list";
  $("#listView").classList.toggle("is-active", isList);
  $("#calendarView").classList.toggle("is-active", !isList);
  markActive("[data-view]", "view", view);

  if (isList) renderList();
  else renderCalendar();
}

function renderList() {
  const shown = filterTasks(tasks, filter);

  $("#taskList").innerHTML = shown.map(taskRow).join("");
  $("#taskList").hidden = shown.length === 0;
  $("#emptyState").hidden = shown.length > 0;
  $("#emptyStateText").textContent = tasks.length
    ? "No tasks match this filter."
    : "No tasks yet. Add your first task!";
  $("#listFooter").style.display = tasks.length ? "" : "none";

  const left = tasks.filter((t) => !t.completed).length;
  $("#remaining").textContent = left + " tasks remaining";
  markActive("[data-filter]", "filter", filter);
}

function taskRow(t) {
  return `
    <li class="task ${t.completed ? "task--done" : ""}">
      <label class="task__check">
        <input type="checkbox" ${t.completed ? "checked" : ""} data-toggle="${t.id}">
        <span class="task__checkbox"></span>
      </label>
      <div class="task__main">
        <span class="task__title">${esc(t.task)}</span>
        <span class="task__date">${dateLabel(t.dueDate)}</span>
      </div>
      <div class="task__actions">
        <button class="icon-btn" data-edit="${t.id}" aria-label="Edit">${EDIT_ICON}</button>
        <button class="icon-btn icon-btn--danger" data-delete="${t.id}" aria-label="Delete">${DELETE_ICON}</button>
      </div>
    </li>`;
}

function renderCalendar() {
  const year = month.getFullYear();
  const m = month.getMonth();
  $("#monthTitle").textContent = month.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const shown = filterTasks(tasks, calFilter);
  const todayISO = iso(new Date());
  $("#dueToday").textContent =
    shown.filter((t) => t.dueDate === todayISO).length + " tasks due today";
  markActive("[data-cal-filter]", "calFilter", calFilter);

  // Понедельник — первый день недели
  const offset = (new Date(year, m, 1).getDay() + 6) % 7;

  let html = "";
  for (let i = 0; i < 42; i++) {
    const day = new Date(year, m, i - offset + 1);
    const dayISO = iso(day);
    const pills = shown
      .filter((t) => t.dueDate === dayISO)
      .map(
        (t) =>
          `<div class="day-task ${t.completed ? "day-task--done" : ""}" style="background:${t.color}">
            <span class="day-task__text" data-edit="${t.id}">${esc(t.task)}</span>
            <button type="button" class="day-task__del" data-delete="${t.id}" aria-label="Delete">×</button>
          </div>`
      )
      .join("");

    const muted = day.getMonth() !== m ? "day--muted" : "";
    const today = dayISO === todayISO ? "day--today" : "";
    html += `
      <div class="day ${muted} ${today}">
        <span class="day__num">${day.getDate()}</span>
        <div class="day__tasks">${pills}</div>
      </div>`;
  }
  $("#calendarGrid").innerHTML = html;
}

// ---------- Модальные окна ----------

function openEdit(id) {
  editId = id;
  $("#editInput").value = find(id).task;
  $("#editModal").hidden = false;
  $("#editInput").focus();
}

function openDelete(id) {
  deleteId = id;
  $("#deleteText").textContent = `Are you sure you want to delete "${find(id).task}"? This action cannot be undone.`;
  $("#deleteModal").hidden = false;
}

function closeModals() {
  $("#editModal").hidden = true;
  $("#deleteModal").hidden = true;
  editId = null;
  deleteId = null;
}

// ---------- События ----------

function addEventHandlers() {
  // Добавление задачи
  $("#addForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("#taskInput").value.trim();
    const date = $("#taskDate").value;
    if (!text || !date) return;
    addTask(text, date);
    $("#taskInput").value = "";
    $("#taskDate").value = iso(new Date());
  });

  // Переключение вида и фильтров
  onClick("[data-view]", (el) => { view = el.dataset.view; render(); });
  onClick("[data-filter]", (el) => { filter = el.dataset.filter; render(); });
  onClick("[data-cal-filter]", (el) => { calFilter = el.dataset.calFilter; render(); });

  // Навигация по месяцам
  $("#prevMonth").addEventListener("click", () => { month.setMonth(month.getMonth() - 1); render(); });
  $("#nextMonth").addEventListener("click", () => { month.setMonth(month.getMonth() + 1); render(); });

  // Клики по задачам (список и календарь) — одно делегирование на документ
  document.addEventListener("click", (e) => {
    const toggle = e.target.closest("[data-toggle]");
    const edit = e.target.closest("[data-edit]");
    const del = e.target.closest("[data-delete]");
    if (toggle) toggleTask(toggle.dataset.toggle);
    else if (edit) openEdit(edit.dataset.edit);
    else if (del) openDelete(del.dataset.delete);
  });

  // Модалка редактирования
  $("#editForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("#editInput").value.trim();
    if (text) editTask(editId, text);
    closeModals();
  });
  $("#editCancel").addEventListener("click", closeModals);
  $("#editClose").addEventListener("click", closeModals);

  // Модалка удаления
  $("#deleteConfirm").addEventListener("click", () => { deleteTask(deleteId); closeModals(); });
  $("#deleteCancel").addEventListener("click", closeModals);
}

// ---------- Вспомогательные функции ----------

// Отфильтровать задачи по режиму
function filterTasks(list, mode) {
  if (mode === "active") return list.filter((t) => !t.completed);
  if (mode === "completed") return list.filter((t) => t.completed);
  return list;
}

// Подсветить активную кнопку в группе
function markActive(selector, attr, value) {
  document.querySelectorAll(selector).forEach((el) => {
    el.classList.toggle("is-active", el.dataset[attr] === value);
  });
}

// Навесить обработчик клика на все элементы группы
function onClick(selector, handler) {
  document.querySelectorAll(selector).forEach((el) => {
    el.addEventListener("click", () => handler(el));
  });
}

// Дата в формат "YYYY-MM-DD"
function iso(date) {
  return date.toLocaleDateString("en-CA");
}

// Дата для показа: "2026-03-25" -> "Mar 25, 2026"
function dateLabel(isoDate) {
  return new Date(isoDate + "T00:00").toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Экранировать текст перед вставкой в HTML
function esc(text) {
  return text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
