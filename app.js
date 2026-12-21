const tasks = [
  {
    id: 1,
    title: "Batching Center ka weekly or monthly summary & avg report banana hai. Kab hoga?",
    created: "11/12/2026 10:56:12",
    deadline: "22/12/2026",
    completed: null,
    revision: 2,
    status: "shifted"
  },
  {
    id: 2,
    title: "Sales team ke liye December ka performance tracker update karna hai",
    created: "18/12/2026 09:20:30",
    deadline: "24/12/2026",
    completed: null,
    revision: 0,
    status: "pending"
  },
  {
    id: 3,
    title: "Operations handbook me revised SOP document add karna hai",
    created: "16/12/2026 14:10:05",
    deadline: "26/12/2026",
    completed: null,
    revision: 1,
    status: "pending"
  },
  {
    id: 4,
    title: "Monthly client review presentation complete kiya",
    created: "03/12/2026 11:30:00",
    deadline: "09/12/2026",
    completed: "10/12/2026",
    revision: 1,
    status: "completed"
  }
];

const DOORS = [
  "Basant", "Jasmin", "Amit Sharma", "Neha Singh", "Rahul Verma",
  "Priya Kapoor", "Sunil Kumar", "Anjali Sharma", "Manoj Gupta",
  "Pooja Singh", "Vikram Patel"
];

let selectedDoor = "All Doors";
const doorTickets = { help: [], support: [] };
const worklists = JSON.parse(localStorage.getItem("portalWorklists") || "[]");
const doorAccounts = {};

DOORS.forEach(door => {
  doorAccounts[door.toLowerCase()] = {
    door,
    role: door === "Basant" ? "Admin" : "User",
    password: door === "Basant" ? "Admin@123" : "Task@123"
  };
});

let currentUser = null;

const checklistTasks = [
  {
    id: "CHK-1",
    title: "DC Weekly Inward (W) (Fri)",
    frequency: "weekly",
    planned: "25/12/2026",
    assignee: "Basant",
    status: "pending"
  },
  {
    id: "CHK-2",
    title: "Master Ki Meeting Ke Bad BBG Sticker Lagana Hai",
    frequency: "weekly",
    planned: "26/12/2026",
    assignee: "Basant",
    status: "pending"
  },
  {
    id: "CHK-3",
    title: "Every Saturday Adhura Ka Audit Karna Hai",
    frequency: "weekly",
    planned: "26/12/2026",
    assignee: "Basant",
    status: "pending"
  },
  {
    id: "CHK-4",
    title: "Daily Production Entry Verify Karna Hai",
    frequency: "daily",
    planned: "21/12/2026",
    assignee: "Basant",
    status: "pending"
  },
  {
    id: "CHK-5",
    title: "Monthly Inventory Reconciliation",
    frequency: "monthly",
    planned: "31/12/2026",
    assignee: "Basant",
    status: "pending"
  },
  {
    id: "CHK-6",
    title: "Yearly Compliance Review",
    frequency: "yearly",
    planned: "31/12/2026",
    assignee: "Basant",
    status: "pending"
  }
];

let activeChecklistFrequency = "weekly";

let activeTab = "pending";
let tasksLoaded = false;

const taskList = document.getElementById("taskList");
const navCount = document.getElementById("navCount");

async function loadRemoteTasks() {
  if (!window.TASK_PORTAL_CONFIG?.apiUrl) return;

  window.taskSheetCallback = data => {
    if (!Array.isArray(data.table?.rows)) {
      showToast("Sheet response could not be read");
      return;
    }
    tasks.splice(0, tasks.length, ...data.table.rows.map(normalizeGvizTask));
    tasksLoaded = true;
    renderTasks();
    loadRemoteTasks();
    loadChecklistTemplates();
  };

  const script = document.createElement("script");
  script.src = window.TASK_PORTAL_CONFIG.apiUrl;
  script.onerror = () => {
    showToast("Sheet sync unavailable. Showing local demo data.");
  };
  document.body.appendChild(script);
}

function parseGvizResponse(raw) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Invalid GViz response");
  return JSON.parse(raw.slice(start, end + 1));
}

function normalizeGvizTask(row, index) {
  const cells = row.c || [];
  const value = column => cells[column]?.v ?? "";
  const status = String(value(6) || "Pending").toLowerCase();

  return {
    id: String(value(1) || `sheet-${index + 1}`),
    title: String(value(2) || "Untitled task"),
    created: String(value(0) || "—"),
    deadline: String(value(9) || "—"),
    assignee: String(value(4) || "Basant"),
    completed: status === "completed" ? String(value(10) || "—") : null,
    revision: Number(value(11) || 0),
    status
  };
}

function normalizeRemoteTask(task, index) {
  return {
    id: task.id || task.taskId || `sheet-${index + 1}`,
    title: task.title || task.taskTitle || "Untitled task",
    created: task.created || task.createdAt || "—",
    deadline: task.deadline || "—",
    completed: task.completed || task.completedAt || null,
    revision: Number(task.revision || 0),
    status: String(task.status || "pending").toLowerCase()
  };
}

function formatCompleted(value) {
  return value || "—";
}

async function updateRemoteTask(taskId, status) {
  if (!window.TASK_PORTAL_CONFIG?.writeApiUrl) return;

  try {
    await fetch(window.TASK_PORTAL_CONFIG.writeApiUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "updateStatus",
        id: taskId,
        status
      })
    });
  } catch (error) {
    showToast("Sheet status update could not be sent");
  }
}

async function updateChecklistRemote(item) {
  if (!window.TASK_PORTAL_CONFIG?.writeApiUrl) return;

  try {
    await fetch(window.TASK_PORTAL_CONFIG.writeApiUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "checklistDone",
        id: item.id,
        title: item.title,
        frequency: item.frequency,
        planned: item.planned,
        assignee: item.assignee,
        expectedCount: 1
      })
    });
  } catch (error) {
    showToast("Checklist completed locally, but Sheet sync failed");
  }
}

async function updateChecklistOccurrenceRemote(item) {
  if (!window.TASK_PORTAL_CONFIG?.writeApiUrl) return;

  try {
    await fetch(window.TASK_PORTAL_CONFIG.writeApiUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "updateChecklistOccurrence",
        id: item.id,
        templateId: item.templateId,
        status: "Completed",
        completedAt: new Date().toISOString(),
        completedBy: item.assignee || currentUser?.door || "Basant"
      })
    });
  } catch (error) {
    showToast("Checklist completion could not sync to Sheet");
  }
}

async function createRemoteTask(task) {
  if (!window.TASK_PORTAL_CONFIG?.writeApiUrl) return;

  try {
    await fetch(window.TASK_PORTAL_CONFIG.writeApiUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "create",
        title: task.title,
        assignedTo: task.assignedTo,
        deadline: task.deadline,
        status: task.status
      })
    });
  } catch (error) {
    showToast("Task saved locally, but Sheet sync failed");
  }
}

async function createRemoteTicket(ticket) {
  if (!window.TASK_PORTAL_CONFIG?.writeApiUrl) return;

  try {
    await fetch(window.TASK_PORTAL_CONFIG.writeApiUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "createTicket",
        id: ticket.id,
        type: ticket.type,
        door: ticket.door,
        subject: ticket.subject,
        details: ticket.details
      })
    });
  } catch (error) {
    showToast("Ticket saved locally, but Sheet sync failed");
  }
}

async function createRemoteChecklistTemplate(template) {
  if (!window.TASK_PORTAL_CONFIG?.writeApiUrl) return;

  try {
    await fetch(window.TASK_PORTAL_CONFIG.writeApiUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "createChecklistTemplate",
        door: template.door,
        title: template.title,
        frequency: template.frequency,
        weekday: template.weekday,
        monthDay: template.monthDay,
        start: template.start,
        end: template.end,
        active: template.active
      })
    });
  } catch (error) {
    showToast("Checklist saved locally, but Sheet sync failed");
  }
}

function renderTasks() {
  const visible = tasks.filter(task => {
    const matchesDoor = !currentUser || currentUser.role === "Admin" ||
      (task.assignee || "Basant") === currentUser.door;
    const matchesTab = activeTab === "completed"
      ? task.status === "completed"
      : task.status !== "completed";
    return matchesDoor && matchesTab;
  });

  navCount.textContent = tasks.filter(task => task.status !== "completed").length;

  if (!visible.length) {
    taskList.innerHTML = '<div class="empty-state">No tasks found in this section.</div>';
    return;
  }

  taskList.innerHTML = visible.map(task => `
    <article class="task-card">
      <div class="task-main">
        <h3 class="task-title">${escapeHtml(task.title)}</h3>
        <div class="task-meta">
          Created: ${task.created}, Deadline: ${task.deadline},
          Completed: ${formatCompleted(task.completed)}, Revision: ${task.revision}
        </div>
      </div>
      <span class="status-pill ${task.status}">${task.status === "pending" ? "Pending" : task.status === "shifted" ? "Shifted" : "Completed"}</span>
      ${task.status !== "completed" ? `
        <div class="task-actions">
          <button class="action-button done" data-action="done" data-id="${task.id}">Mark Done</button>
          <button class="action-button shift" data-action="shift" data-id="${task.id}">Shift Deadline</button>
        </div>` : ""}
    </article>
  `).join("");
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(item => item.classList.remove("active"));
    tab.classList.add("active");
    activeTab = tab.dataset.tab;
    renderTasks();
  });
});

taskList.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const task = tasks.find(item => String(item.id) === String(button.dataset.id));

  if (button.dataset.action === "done") {
    task.status = "completed";
    task.completed = new Date().toLocaleDateString("en-GB");
    showToast("Task marked as completed");
    updateRemoteTask(task.id, "completed");
  } else {
    const current = new Date(task.deadline.split("/").reverse().join("-"));
    current.setDate(current.getDate() + 1);
    task.deadline = current.toLocaleDateString("en-GB");
    task.status = "shifted";
    showToast("Deadline shifted by one day");
    updateRemoteTask(task.id, "shifted");
  }
  renderTasks();
});

const modal = document.getElementById("taskModal");
const taskForm = document.getElementById("taskForm");
const taskDeadline = document.getElementById("taskDeadline");

function openModal() {
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  taskDeadline.value = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  setTimeout(() => document.getElementById("taskTitle").focus(), 50);
}

function closeModal() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  taskForm.reset();
}

document.getElementById("newTaskButton").addEventListener("click", openModal);
document.getElementById("closeModal").addEventListener("click", closeModal);
document.getElementById("cancelModal").addEventListener("click", closeModal);
modal.addEventListener("click", event => { if (event.target === modal) closeModal(); });

taskForm.addEventListener("submit", event => {
  event.preventDefault();
  const title = document.getElementById("taskTitle").value.trim();
  const deadline = new Date(taskDeadline.value + "T00:00:00");
  const assignee = document.getElementById("taskAssignee").value;
  if (!title || Number.isNaN(deadline.getTime())) return;

  tasks.unshift({
    id: Date.now(),
    title,
    created: new Date().toLocaleString("en-GB"),
    deadline: deadline.toLocaleDateString("en-GB"),
    assignee,
    completed: null,
    revision: 0,
    status: "pending"
  });
  createRemoteTask({
    title,
    assignedTo: assignee,
    deadline: taskDeadline.value,
    status: "Pending"
  });
  activeTab = "pending";
  document.querySelectorAll(".tab").forEach((tab, index) => tab.classList.toggle("active", index === 0));
  renderTasks();
  closeModal();
  showToast("New task created");
});

const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");

function closeSidebar() {
  sidebar.classList.remove("open");
  sidebarOverlay.classList.remove("open");
}
document.getElementById("menuButton").addEventListener("click", () => {
  sidebar.classList.add("open");
  sidebarOverlay.classList.add("open");
});
document.getElementById("closeSidebar").addEventListener("click", closeSidebar);
sidebarOverlay.addEventListener("click", closeSidebar);

document.querySelectorAll(".nav-item").forEach(item => {
  item.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(nav => nav.classList.remove("active"));
    item.classList.add("active");
    const delegationView = document.getElementById("delegationView");
    const dashboardView = document.getElementById("dashboardView");
    const checklistView = document.getElementById("checklistView");

    if (item.dataset.page === "Dashboard") {
      delegationView.hidden = true;
      dashboardView.hidden = false;
      checklistView.hidden = true;
      document.getElementById("helpTicketView").hidden = true;
      document.getElementById("supportTicketView").hidden = true;
      document.getElementById("worklistView").hidden = true;
      renderDashboard();
    } else if (item.dataset.page === "Delegation") {
      delegationView.hidden = false;
      dashboardView.hidden = true;
      checklistView.hidden = true;
      document.getElementById("helpTicketView").hidden = true;
      document.getElementById("supportTicketView").hidden = true;
      document.getElementById("worklistView").hidden = true;
    } else if (item.dataset.page === "Checklist") {
      delegationView.hidden = true;
      dashboardView.hidden = true;
      checklistView.hidden = false;
      document.getElementById("helpTicketView").hidden = true;
      document.getElementById("supportTicketView").hidden = true;
      document.getElementById("worklistView").hidden = true;
      loadRemoteTasks();
      renderChecklist();
    } else if (item.dataset.page === "Help Ticket") {
      delegationView.hidden = true;
      dashboardView.hidden = true;
      checklistView.hidden = true;
      document.getElementById("helpTicketView").hidden = false;
      document.getElementById("supportTicketView").hidden = true;
      document.getElementById("worklistView").hidden = true;
      renderTickets("help");
    } else if (item.dataset.page === "Support Ticket") {
      delegationView.hidden = true;
      dashboardView.hidden = true;
      checklistView.hidden = true;
      document.getElementById("helpTicketView").hidden = true;
      document.getElementById("supportTicketView").hidden = false;
      document.getElementById("worklistView").hidden = true;
      renderTickets("support");
    } else if (item.dataset.page === "WorkList") {
      delegationView.hidden = true;
      dashboardView.hidden = true;
      checklistView.hidden = true;
      document.getElementById("helpTicketView").hidden = true;
      document.getElementById("supportTicketView").hidden = true;
      document.getElementById("worklistView").hidden = false;
      renderWorklists();
    } else {
      showToast(`${item.dataset.page} is ready for integration`);
    }
    closeSidebar();
  });
});

function renderDashboard() {
  const panelName = document.querySelector(".dashboard-panel-head strong");
  if (panelName) panelName.textContent = selectedDoor;
  const now = new Date();
  const year = now.getFullYear();
  const selectedMonth = Number(document.getElementById("dashboardMonth").value);
  const selectedWeek = Number(document.getElementById("dashboardWeek").value);
  const start = new Date(year, selectedMonth, 1 + ((selectedWeek - 1) * 7));
  const monthEnd = new Date(year, selectedMonth + 1, 0);
  const end = new Date(year, selectedMonth, Math.min(selectedWeek * 7, monthEnd.getDate()), 23, 59, 59);
  const startTime = new Date(year, selectedMonth, start.getDate()).getTime();
  const endTime = end.getTime();

  document.getElementById("dashboardDateRange").textContent =
    `${start.toLocaleDateString("en-GB")} — ${end.toLocaleDateString("en-GB")}`;

  const delegationTasks = tasks.filter(task => {
    const date = parsePortalDate(task.deadline || task.created);
    const matchesDoor = selectedDoor === "All Doors" || task.assignee === selectedDoor;
    return matchesDoor && date && date.getTime() >= startTime && date.getTime() <= endTime;
  });
  const checklistInPeriod = checklistTasks.filter(task => {
    const date = parsePortalDate(task.completedAt || task.planned);
    const matchesDoor = selectedDoor === "All Doors" || task.assignee === selectedDoor;
    return matchesDoor && date && date.getTime() >= startTime && date.getTime() <= endTime;
  });
  const ticketsInPeriod = [...doorTickets.help, ...doorTickets.support].filter(ticket => {
    const date = parsePortalDate(ticket.created);
    const matchesDoor = selectedDoor === "All Doors" || ticket.door === selectedDoor;
    return matchesDoor && date && date.getTime() >= startTime && date.getTime() <= endTime;
  });
  const withoutDelegationItems = checklistInPeriod.concat(ticketsInPeriod);

  setDashboardMetrics("metric", getTaskMetrics(delegationTasks));
  setDashboardMetrics("none", getTaskMetrics(withoutDelegationItems));
  setDashboardMetrics("overall", getCombinedMetrics(delegationTasks, withoutDelegationItems));
}

function parsePortalDate(value) {
  if (!value) return null;
  const datePart = String(value).split(",")[0];
  const usMatch = datePart.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (usMatch) {
    const first = Number(usMatch[1]);
    const second = Number(usMatch[2]);
    const year = Number(usMatch[3]);
    if (first > 12 && second <= 12) {
      return new Date(year, second - 1, first);
    }
    if (second > 12 && first <= 12) {
      return new Date(year, first - 1, second);
    }
  }
  const match = datePart.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getTaskMetrics(items) {
  const total = items.length;
  const completed = items.filter(item => item.status === "completed").length;
  const pending = items.filter(item => item.status !== "completed").length;
  const shifted = items.filter(item => item.status === "shifted").length;
  const onTime = completed;
  const pendingPercent = total ? (pending / total) * 100 : 0;
  const delayPercent = total ? (shifted / total) * 100 : 0;
  const score = total ? ((onTime / total) * 100) - pendingPercent : 0;
  return { total, completed, onTime, pending, pendingPercent, delayPercent, score };
}

function getCombinedMetrics(delegationItems, checklistItems) {
  const combined = delegationItems.concat(checklistItems);
  return getTaskMetrics(combined);
}

function setDashboardMetrics(prefix, metrics) {
  const ids = prefix === "metric"
    ? ["metricTotal", "metricCompleted", "metricOnTime", "metricPending", "metricPendingPercent", "metricDelay", "metricScore"]
    : prefix === "none"
      ? ["noneTotal", "noneCompleted", "noneOnTime", "nonePending", "nonePendingPercent", "noneDelay", "noneScore"]
      : ["overallTotal", "overallCompleted", "overallOnTime", "overallPending", "overallPendingPercent", "overallDelay", "overallScore"];

  document.getElementById(ids[0]).textContent = metrics.total;
  document.getElementById(ids[1]).textContent = metrics.completed;
  document.getElementById(ids[2]).textContent = metrics.onTime;
  document.getElementById(ids[3]).textContent = metrics.pending;
  document.getElementById(ids[4]).textContent = `${metrics.pendingPercent.toFixed(2)}%`;
  document.getElementById(ids[5]).textContent = `${metrics.delayPercent.toFixed(2)}%`;
  document.getElementById(ids[6]).textContent = `${metrics.score.toFixed(2)}%`;
}

const dashboardMonth = document.getElementById("dashboardMonth");
const dashboardWeek = document.getElementById("dashboardWeek");
const dashboardDoor = document.getElementById("dashboardDoor");
dashboardMonth.value = String(new Date().getMonth());
dashboardWeek.value = String(Math.min(5, Math.ceil(new Date().getDate() / 7)));
dashboardMonth.addEventListener("change", renderDashboard);
dashboardWeek.addEventListener("change", renderDashboard);
dashboardDoor.addEventListener("change", () => {
  selectedDoor = dashboardDoor.value;
  renderDashboard();
  if (!document.getElementById("helpTicketView").hidden) renderTickets("help");
  if (!document.getElementById("supportTicketView").hidden) renderTickets("support");
});

function renderChecklist() {
  const checklistList = document.getElementById("checklistList");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const visible = checklistTasks.filter(item => {
    if (item.active === "No") return false;
    if (item.status === "completed") return false;
    const matchesDoor = selectedDoor === "All Doors" || item.assignee === selectedDoor;
    const occurrence = parsePortalDate(item.occurrenceDate || item.planned);
    if (!occurrence) return false;

    if (activeChecklistFrequency === "pending") {
      return matchesDoor && item.status === "pending";
    }
    if (activeChecklistFrequency === "daily") {
      return matchesDoor && item.frequency === "daily" &&
        occurrence.getTime() === today.getTime();
    }
    if (activeChecklistFrequency === "weekly") {
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      return matchesDoor && item.frequency === "weekly" &&
        occurrence >= weekStart && occurrence <= weekEnd;
    }
    if (activeChecklistFrequency === "monthly") {
      const advanceDate = new Date(today);
      advanceDate.setDate(today.getDate() + 5);
      return matchesDoor && item.frequency === "monthly" &&
        (occurrence.getTime() === today.getTime() ||
          (occurrence >= today && occurrence <= advanceDate));
    }
    if (activeChecklistFrequency === "yearly") {
      const advanceDate = new Date(today);
      advanceDate.setMonth(today.getMonth() + 1);
      return matchesDoor && item.frequency === "yearly" &&
        occurrence >= today && occurrence <= advanceDate;
    }
    return matchesDoor && item.frequency === activeChecklistFrequency;
  });

  if (!visible.length) {
    checklistList.innerHTML = '<div class="empty-state">No checklist items found.</div>';
    return;
  }

  checklistList.innerHTML = visible.map(item => `
    <article class="checklist-card">
      <div>
        <h3>${escapeHtml(item.title)}</h3>
        <div class="checklist-meta">
          <span>Frequency: ${item.frequency[0].toUpperCase() + item.frequency.slice(1)}</span>
          <span>Planned: ${item.occurrenceDate || item.planned}</span>
        </div>
      </div>
      ${item.status === "pending"
        ? `<button class="action-button done checklist-done" data-checklist-id="${item.id}">Mark Done</button>`
        : `<span class="status-pill completed">Completed</span>`}
    </article>
  `).join("");
}

document.querySelectorAll(".checklist-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".checklist-tab").forEach(item => item.classList.remove("active"));
    tab.classList.add("active");
    activeChecklistFrequency = tab.dataset.frequency;
    renderChecklist();
  });
});

const checklistModal = document.getElementById("checklistModal");
const checklistForm = document.getElementById("checklistForm");
const checklistFrequency = document.getElementById("checklistFrequency");
const weeklyDayField = document.getElementById("weeklyDayField");
const monthlyDayField = document.getElementById("monthlyDayField");

function openChecklistModal() {
  checklistModal.classList.add("open");
  checklistModal.setAttribute("aria-hidden", "false");
  const today = new Date();
  const end = new Date(today);
  end.setMonth(end.getMonth() + 2);
  document.getElementById("checklistStartDate").value = today.toISOString().slice(0, 10);
  document.getElementById("checklistEndDate").value = end.toISOString().slice(0, 10);
  setTimeout(() => document.getElementById("checklistTitle").focus(), 50);
}

function closeChecklistModal() {
  checklistModal.classList.remove("open");
  checklistModal.setAttribute("aria-hidden", "true");
  checklistForm.reset();
}

document.getElementById("newChecklistButton").addEventListener("click", openChecklistModal);
document.getElementById("closeChecklistModal").addEventListener("click", closeChecklistModal);
document.getElementById("cancelChecklistModal").addEventListener("click", closeChecklistModal);
checklistModal.addEventListener("click", event => {
  if (event.target === checklistModal) closeChecklistModal();
});

checklistFrequency.addEventListener("change", () => {
  const weekly = checklistFrequency.value === "weekly";
  const monthly = checklistFrequency.value === "monthly";
  weeklyDayField.style.display = weekly ? "grid" : "none";
  monthlyDayField.style.display = monthly ? "grid" : "none";
});
checklistFrequency.dispatchEvent(new Event("change"));

checklistForm.addEventListener("submit", event => {
  event.preventDefault();
  const door = document.getElementById("checklistDoor").value;
  const title = document.getElementById("checklistTitle").value.trim();
  const frequency = checklistFrequency.value;
  const weekday = document.getElementById("checklistWeekday").value;
  const monthDay = document.getElementById("checklistMonthDay").value;
  const start = document.getElementById("checklistStartDate").value;
  const end = document.getElementById("checklistEndDate").value;
  const active = document.getElementById("checklistActive").value;
  if (!title || !start || !end) return;

  const occurrences = active === "Yes"
  ? generateChecklistOccurrences({ frequency, weekday, monthDay, start, end })
  : [];

  occurrences.forEach((occurrence, index) => {
    checklistTasks.push({
      id: `CHK-${Date.now()}-${index}`,
      templateId: `CHK-${Date.now()}`,
      title,
      frequency,
      planned: formatPortalDate(occurrence),
      occurrenceDate: formatPortalDate(occurrence),
      assignee: door,
      active: active,
      status: "pending"
    });
  });

  closeChecklistModal();
  renderChecklist();
  showToast(`${occurrences.length} checklist occurrences created for ${door}`);
  createRemoteChecklistTemplate({ door, title, frequency, weekday, monthDay, start, end, active });
});

function generateChecklistOccurrences(template) {
  const start = new Date(template.start + "T00:00:00");
  const end = new Date(template.end + "T00:00:00");
  const occurrences = [];
  const cursor = new Date(start);

  while (cursor <= end) {
    let include = false;
    if (template.frequency === "daily") include = true;
    if (template.frequency === "weekly") include = cursor.getDay() === Number(template.weekday);
    if (template.frequency === "monthly") include = cursor.getDate() === Number(template.monthDay);
    if (template.frequency === "yearly") include =
      cursor.getMonth() === start.getMonth() && cursor.getDate() === start.getDate();

    if (include) occurrences.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return occurrences;
}

function formatPortalDate(date) {
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

document.getElementById("checklistList").addEventListener("click", event => {
  const button = event.target.closest("[data-checklist-id]");
  if (!button) return;
  const item = checklistTasks.find(task => task.id === button.dataset.checklistId);
  item.status = "completed";
  item.completedAt = new Date().toLocaleDateString("en-GB");
  renderChecklist();
  renderDashboard();
  updateChecklistRemote(item);
  updateChecklistOccurrenceRemote(item);
  showToast("Checklist work marked as completed");
});

let activeTicketType = "help";

function openTicketModal(type) {
  activeTicketType = type;
  const modal = document.getElementById("ticketModal");
  document.getElementById("ticketModalTitle").textContent =
    type === "help" ? "Create Help Ticket" : "Create Support Ticket";
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  setTimeout(() => document.getElementById("ticketSubject").focus(), 50);
}

function closeTicketModal() {
  const modal = document.getElementById("ticketModal");
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.getElementById("ticketForm").reset();
}

document.getElementById("newHelpTicket").addEventListener("click", () => openTicketModal("help"));
document.getElementById("newSupportTicket").addEventListener("click", () => openTicketModal("support"));
document.getElementById("closeTicketModal").addEventListener("click", closeTicketModal);
document.getElementById("cancelTicketModal").addEventListener("click", closeTicketModal);
document.getElementById("ticketModal").addEventListener("click", event => {
  if (event.target === document.getElementById("ticketModal")) closeTicketModal();
});

document.getElementById("ticketForm").addEventListener("submit", event => {
  event.preventDefault();
  const door = document.getElementById("ticketDoor").value;
  const subject = document.getElementById("ticketSubject").value.trim();
  const details = document.getElementById("ticketDetails").value.trim();
  if (!subject) return;

  doorTickets[activeTicketType].unshift({
    id: `${activeTicketType === "help" ? "HT" : "ST"}-${Date.now()}`,
    door,
    subject,
    details,
    status: "Open",
    created: new Date().toLocaleString("en-GB")
  });
  closeTicketModal();
  renderTickets(activeTicketType);
  createRemoteTicket({
    id: doorTickets[activeTicketType][0].id,
    type: activeTicketType,
    door,
    subject,
    details
  });
  showToast(`${activeTicketType === "help" ? "Help" : "Support"} ticket created for ${door}`);
});

function renderTickets(type) {
  const listId = type === "help" ? "helpTicketList" : "supportTicketList";
  const list = document.getElementById(listId);
  const visible = doorTickets[type].filter(ticket =>
    selectedDoor === "All Doors" || ticket.door === selectedDoor
  );

  if (!visible.length) {
    list.innerHTML = '<div class="empty-state">No tickets found for the selected door.</div>';
    return;
  }

  list.innerHTML = visible.map(ticket => `
    <article class="ticket-card">
      <div>
        <h3>${escapeHtml(ticket.subject)}</h3>
        <p>${escapeHtml(ticket.details || "No additional details")}</p>
        <div class="ticket-meta">Door: ${escapeHtml(ticket.door)} • Created: ${ticket.created}</div>
      </div>
      <span class="status-pill pending">${escapeHtml(ticket.status)}</span>
    </article>
  `).join("");
}

function openWorklistModal() {
  const modal = document.getElementById("worklistModal");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");

  const doorSelect = document.getElementById("worklistDoor");
  if (currentUser && currentUser.role !== "Admin") {
    doorSelect.innerHTML = `<option value="${currentUser.door}">${currentUser.door}</option>`;
  }
  setTimeout(() => document.getElementById("worklistName").focus(), 50);
}

function closeWorklistModal() {
  const modal = document.getElementById("worklistModal");
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.getElementById("worklistForm").reset();
}

function visibleWorklists() {
  const query = document.getElementById("worklistSearch").value.trim().toLowerCase();
  return worklists.filter(item => {
    const matchesDoor = !currentUser || currentUser.role === "Admin" || item.door === currentUser.door;
    const matchesSearch = !query ||
      item.name.toLowerCase().includes(query) ||
      (item.description || "").toLowerCase().includes(query);
    return matchesDoor && matchesSearch;
  });
}

function renderWorklists() {
  const visible = visibleWorklists();
  const empty = document.getElementById("worklistEmpty");
  const list = document.getElementById("worklistList");
  const name = currentUser ? currentUser.door : "Basant";
  document.getElementById("worklistSubtitle").textContent =
    `Welcome, ${name} · ${visible.length} worklist${visible.length === 1 ? "" : "s"}`;

  empty.hidden = visible.length > 0;
  list.hidden = visible.length === 0;
  list.innerHTML = visible.map(item => `
    <article class="worklist-card">
      <h3>${escapeHtml(item.name)}</h3>
      <p>${escapeHtml(item.description || "No description")}</p>
      <small>${escapeHtml(item.door)} · ${item.created}</small>
    </article>
  `).join("");
}

document.getElementById("addWorklistButton").addEventListener("click", openWorklistModal);
document.getElementById("createFirstWorklist").addEventListener("click", openWorklistModal);
document.getElementById("closeWorklistModal").addEventListener("click", closeWorklistModal);
document.getElementById("cancelWorklistModal").addEventListener("click", closeWorklistModal);
document.getElementById("worklistModal").addEventListener("click", event => {
  if (event.target === document.getElementById("worklistModal")) closeWorklistModal();
});
document.getElementById("worklistSearch").addEventListener("input", renderWorklists);

document.getElementById("worklistForm").addEventListener("submit", event => {
  event.preventDefault();
  const name = document.getElementById("worklistName").value.trim();
  const description = document.getElementById("worklistDescription").value.trim();
  const door = document.getElementById("worklistDoor").value;
  if (!name) return;

  worklists.unshift({
    id: `WL-${Date.now()}`,
    name,
    description,
    door,
    created: new Date().toLocaleDateString("en-GB")
  });
  localStorage.setItem("portalWorklists", JSON.stringify(worklists));
  closeWorklistModal();
  renderWorklists();
  showToast("Worklist created");
});

document.getElementById("bulkWorklistUpload").addEventListener("change", event => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const lines = String(reader.result).split(/\r?\n/).filter(line => line.trim());
    let added = 0;
    lines.slice(1).forEach(line => {
      const [name, description = "", door = currentUser?.door || "Basant"] = line.split(",").map(value => value.trim());
      if (!name) return;
      worklists.unshift({
        id: `WL-${Date.now()}-${added}`,
        name,
        description,
        door: DOORS.includes(door) ? door : (currentUser?.door || "Basant"),
        created: new Date().toLocaleDateString("en-GB")
      });
      added += 1;
    });
    localStorage.setItem("portalWorklists", JSON.stringify(worklists));
    renderWorklists();
    showToast(`${added} worklists uploaded`);
  };
  reader.readAsText(file);
  event.target.value = "";
});

document.getElementById("downloadWorklistExcel").addEventListener("click", () => {
  const rows = [["Name", "Description", "Door", "Created"], ...visibleWorklists().map(item =>
    [item.name, item.description || "", item.door, item.created])];
  const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
  downloadFile(csv, "worklists.csv", "text/csv");
});

document.getElementById("downloadWorklistPdf").addEventListener("click", () => {
  const printable = window.open("", "_blank");
  if (!printable) return;
  printable.document.write(`<html><head><title>My Worklist</title></head><body><h1>My Worklist</h1>${visibleWorklists().map(item =>
    `<p><strong>${escapeHtml(item.name)}</strong><br>${escapeHtml(item.description || "")}<br>${escapeHtml(item.door)} · ${item.created}</p>`).join("")}</body></html>`);
  printable.document.close();
  printable.focus();
  printable.print();
});

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

let toastTimer;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function renderCalendarTicker() {
  const ticker = document.getElementById("calendarTicker");
  if (!ticker) return;

  const now = new Date();
  const day = now.toLocaleDateString("en-IN", { weekday: "long" });
  const date = now.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
  const item = `<span><b>${day}</b> &nbsp; • &nbsp; ${date}</span>`;
  ticker.innerHTML = item + item;
}

renderCalendarTicker();

const loginScreen = document.getElementById("loginScreen");
const loginForm = document.getElementById("loginForm");
const profileButton = document.getElementById("profileButton");

function applySession() {
  if (!currentUser) return;
  selectedDoor = currentUser.role === "Admin" ? "All Doors" : currentUser.door;

  const profileName = profileButton.querySelector("span:nth-child(2)");
  if (profileName) profileName.textContent = currentUser.door;

  const profileAvatar = profileButton.querySelector(".avatar");
  if (profileAvatar) profileAvatar.textContent = currentUser.door.charAt(0).toUpperCase();

  const badge = profileButton.querySelector(".admin-badge");
  if (badge) badge.textContent = currentUser.role;

  const dashboardDoor = document.getElementById("dashboardDoor");
  if (dashboardDoor) {
    dashboardDoor.value = selectedDoor;
    dashboardDoor.disabled = currentUser.role !== "Admin";
  }

  const taskAssignee = document.getElementById("taskAssignee");
  if (taskAssignee) {
    if (currentUser.role !== "Admin") {
      taskAssignee.innerHTML = `<option value="${currentUser.door}">${currentUser.door}</option>`;
      taskAssignee.disabled = true;
    }
  }

  const checklistDoor = document.getElementById("checklistDoor");
  if (checklistDoor) {
    if (currentUser.role !== "Admin") {
      checklistDoor.innerHTML = `<option value="${currentUser.door}">${currentUser.door}</option>`;
      checklistDoor.disabled = true;
    }
  }

  const ticketDoor = document.getElementById("ticketDoor");
  if (ticketDoor) {
    if (currentUser.role !== "Admin") {
      ticketDoor.innerHTML = `<option value="${currentUser.door}">${currentUser.door}</option>`;
      ticketDoor.disabled = true;
    }
  }

  loginScreen.classList.add("hidden");
  sessionStorage.setItem("taskPortalUser", JSON.stringify(currentUser));
  renderTasks();
  renderChecklist();
  renderDashboard();
}

loginForm.addEventListener("submit", event => {
  event.preventDefault();
  const loginId = document.getElementById("loginId").value.trim();
  const password = document.getElementById("loginPassword").value;
  const account = doorAccounts[loginId.toLowerCase()];

  if (!account || account.password !== password) {
    showToast("Invalid Login ID or Password");
    return;
  }

  currentUser = { door: account.door, role: account.role };
  applySession();
  showToast(`Welcome ${account.door}`);
});

const savedUser = JSON.parse(sessionStorage.getItem("taskPortalUser") || "null");
if (savedUser && DOORS.includes(savedUser.door)) {
  currentUser = savedUser;
  applySession();
} else {
  loginScreen.classList.remove("hidden");
}

profileButton.addEventListener("click", () => {
  if (!currentUser) return;
  const confirmed = window.confirm("Logout from this portal?");
  if (!confirmed) return;
  sessionStorage.removeItem("taskPortalUser");
  location.reload();
});

const forgotModal = document.getElementById("forgotModal");
document.getElementById("forgotPasswordButton").addEventListener("click", () => {
  forgotModal.classList.add("open");
  forgotModal.setAttribute("aria-hidden", "false");
  document.getElementById("forgotLoginId").value = document.getElementById("loginId").value;
});
function closeForgotModal() {
  forgotModal.classList.remove("open");
  forgotModal.setAttribute("aria-hidden", "true");
  document.getElementById("forgotForm").reset();
}
document.getElementById("closeForgotModal").addEventListener("click", closeForgotModal);
document.getElementById("cancelForgotModal").addEventListener("click", closeForgotModal);

document.getElementById("forgotForm").addEventListener("submit", event => {
  event.preventDefault();
  const loginId = document.getElementById("forgotLoginId").value.trim();
  const account = doorAccounts[loginId.toLowerCase()];
  if (!account) {
    showToast("Login ID not found");
    return;
  }
  const temporaryPassword = `TM${Math.floor(100000 + Math.random() * 900000)}!`;
  account.password = temporaryPassword;
  closeForgotModal();
  resetRemotePassword(account.door, temporaryPassword);
  window.alert(`Temporary password for ${account.door}: ${temporaryPassword}`);
});

async function resetRemotePassword(door, password) {
  if (!window.TASK_PORTAL_CONFIG?.writeApiUrl) return;
  try {
    await fetch(window.TASK_PORTAL_CONFIG.writeApiUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "resetPassword",
        door,
        password
      })
    });
  } catch (error) {
    showToast("Password changed locally only");
  }
}

const sheetTemplateActive = new Map();

function gvizSheetUrl(sheetName, callbackName) {
  const sheetId = "1s3fTfJyRJ4qvxou2zLFWItlv_-ZZHxpF4BIxhKlfGn0";
  return `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json;responseHandler:${callbackName}&sheet=${encodeURIComponent(sheetName)}`;
}

function loadChecklistTemplates() {
  window.checklistTemplateCallback = data => {
    const rows = data.table?.rows || [];
    sheetTemplateActive.clear();
    rows.forEach(row => {
      const cells = row.c || [];
      const templateId = cells[0]?.v;
      const active = String(cells[8]?.v || "No").toLowerCase();
      if (templateId) sheetTemplateActive.set(String(templateId), active === "yes");
    });
    loadChecklistOccurrences();
  };

  const script = document.createElement("script");
  script.src = gvizSheetUrl("Checklist Templates", "checklistTemplateCallback");
  script.onerror = () => {};
  document.body.appendChild(script);
}

function gvizDateText(cell) {
  if (!cell) return "";
  return cell.f || String(cell.v || "");
}

function loadChecklistOccurrences() {
  window.checklistOccurrenceCallback = data => {
    const rows = data.table?.rows || [];
    rows.forEach(row => {
      const cells = row.c || [];
      const templateId = String(cells[1]?.v || "");
      if (templateId && sheetTemplateActive.get(templateId) === false) return;
      if (!sheetTemplateActive.has(templateId)) return;

      const occurrence = {
        id: String(cells[0]?.v || `CHK-SHEET-${rows.indexOf(row)}`),
        templateId,
        title: String(cells[3]?.v || "Untitled Checklist"),
        frequency: String(cells[4]?.v || "daily").toLowerCase(),
        planned: gvizDateText(cells[5]),
        occurrenceDate: gvizDateText(cells[5]),
        assignee: String(cells[2]?.v || "Basant"),
        active: "Yes",
        status: String(cells[6]?.v || "Pending").toLowerCase()
      };

      if (occurrence.status === "completed") occurrence.completedAt = gvizDateText(cells[7]);
      const existingIndex = checklistTasks.findIndex(item => item.id === occurrence.id);
      if (existingIndex >= 0) checklistTasks[existingIndex] = occurrence;
      else checklistTasks.push(occurrence);
    });
    renderChecklist();
  };

  const script = document.createElement("script");
  script.src = gvizSheetUrl("Checklist Occurrences", "checklistOccurrenceCallback");
  script.onerror = () => {};
  document.body.appendChild(script);
}

renderTasks();
