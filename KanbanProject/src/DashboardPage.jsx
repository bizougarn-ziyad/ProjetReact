import { useEffect, useMemo, useRef, useState } from 'react'
import taskioLogo from './assets/logo.png'
import { apiRequest, ensureCsrfCookie } from './lib/api'
import './Dashboard.css'

const columns = [
  { id: 'backlog', title: 'Backlog', tone: 'slate' },
  { id: 'todo', title: 'To do', tone: 'blue' },
  { id: 'in_progress', title: 'In progress', tone: 'violet' },
  { id: 'review', title: 'In review', tone: 'amber' },
  { id: 'done', title: 'Done', tone: 'green' },
]

const priorities = [
  { id: 'low', title: 'Low' },
  { id: 'medium', title: 'Medium' },
  { id: 'high', title: 'High' },
  { id: 'urgent', title: 'Urgent' },
]

const emptyDraft = {
  title: '',
  description: '',
  status: 'todo',
  priority: 'medium',
  label: '',
  due_date: '',
  assignee_id: '',
}

const iconShapes = {
  board: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></>,
  chart: <><path d="M12 3v9h9" /><path d="M20.5 15A9 9 0 1 1 9 3.5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  close: <path d="m18 6-12 12M6 6l12 12" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  signOut: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
  trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /><path d="M10 11v5M14 11v5" /></>,
  alert: <><path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 3h.01" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
}

function Icon({ name, size = 18, filled = false }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconShapes[name]}
    </svg>
  )
}

function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('')
}

function formatDueDate(value) {
  if (!value) return 'No due date'

  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

function formatNotificationTime(value) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime())
  const minutes = Math.floor(elapsed / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function localDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function TaskCard({ task, onEdit, onDragStart, onDragEnd, isDragging, readOnly, canEdit }) {
  const assignee = task.assignee
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const isOverdue = task.due_date
    && task.status !== 'done'
    && task.due_date < today

  return (
    <article
      className={`task-card${isDragging ? ' is-dragging' : ''}`}
      draggable={!readOnly && canEdit}
      onDragEnd={onDragEnd}
      onDragStart={(event) => onDragStart(event, task)}
    >
      <div className="task-card-heading">
        {task.label
          ? <span className="task-label">{task.label}</span>
          : <span className="task-label task-label-empty">Task</span>}
        {!readOnly && canEdit && (
          <button
            aria-label={`Edit ${task.title}`}
            className="task-edit-button"
            onClick={() => onEdit(task)}
            type="button"
          >
            <span aria-hidden="true">···</span>
          </button>
        )}
      </div>
      <h3>{task.title}</h3>
      {task.description && <p className="task-description">{task.description}</p>}
      <div className="task-card-footer">
        <span className={`task-priority priority-${task.priority}`}>{task.priority}</span>
        <span className={`task-due${isOverdue ? ' is-overdue' : ''}`} title={task.due_date || 'No due date'}>
          <Icon name="calendar" size={14} />
          {formatDueDate(task.due_date)}
        </span>
        <span className={`task-assignee${assignee ? '' : ' task-assignee-empty'}`} title={assignee?.name || 'Unassigned'}>
          {assignee ? initials(assignee.name) : '—'}
        </span>
      </div>
    </article>
  )
}

function TaskModal({ task, members, allowAssignment, autoAssignToUser, canDeleteTask, canMarkDone, saving, onClose, onDelete, onSave }) {
  const isEditing = Boolean(task.id)

  return (
    <div
      className="task-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <section aria-labelledby="task-modal-title" aria-modal="true" className="task-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">{isEditing ? 'Task details' : 'New task'}</p>
            <h2 id="task-modal-title">{isEditing ? 'Edit task' : 'Create a task'}</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" disabled={saving} onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <form className="task-modal-form" onSubmit={onSave}>
          <label>
            <span>Task name</span>
            <input autoFocus maxLength={120} name="title" onChange={task.onChange} required value={task.title} />
          </label>
          <label>
            <span>Description <small>Optional</small></span>
            <textarea maxLength={2000} name="description" onChange={task.onChange} rows={4} value={task.description || ''} />
          </label>
          <div className="task-form-grid">
            <label>
              <span>Status</span>
              <select name="status" onChange={task.onChange} value={task.status}>
                {columns
                  .filter((column) => column.id !== 'done' || canMarkDone || task.status === 'done')
                  .map((column) => <option key={column.id} value={column.id}>{column.title}</option>)}
              </select>
            </label>
            <label>
              <span>Priority</span>
              <select name="priority" onChange={task.onChange} value={task.priority}>
                {priorities.map((priority) => <option key={priority.id} value={priority.id}>{priority.title}</option>)}
              </select>
            </label>
          </div>
          <div className="task-form-grid">
            <label>
              <span>Label <small>Optional</small></span>
              <input maxLength={40} name="label" onChange={task.onChange} placeholder="e.g. Design" value={task.label || ''} />
            </label>
            <label>
              <span>Due date <small>Optional</small></span>
              <input name="due_date" onChange={task.onChange} type="date" value={task.due_date || ''} />
            </label>
          </div>
          {allowAssignment && (
            <label>
              <span>Assign to</span>
              <select name="assignee_id" onChange={task.onChange} value={task.assignee_id || ''}>
                <option value="">Unassigned</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>{member.name}</option>
                ))}
              </select>
            </label>
          )}
          {autoAssignToUser && !isEditing && (
            <p className="group-modal-note">New tasks you create are assigned to you. A workflow admin can reassign them later.</p>
          )}
          <footer className="task-modal-actions">
            {isEditing && canDeleteTask && (
              <button className="dashboard-delete-button" disabled={saving} onClick={onDelete} type="button">
                <Icon name="trash" size={15} /> Delete task
              </button>
            )}
            <div className="task-modal-actions-end">
              <button className="dashboard-secondary-button" disabled={saving} onClick={onClose} type="button">Cancel</button>
              <button className="dashboard-primary-button" disabled={saving} type="submit">
                {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create task'}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  )
}

function AddCollaboratorModal({ email, saving, onChange, onClose, onSubmit }) {
  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section aria-labelledby="collaborator-title" aria-modal="true" className="task-modal group-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">Product launch workspace</p>
            <h2 id="collaborator-title">Add a collaborator</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" disabled={saving} onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <form className="task-modal-form" onSubmit={onSubmit}>
          <label>
            <span>Taskio account email</span>
            <input autoComplete="email" autoFocus onChange={onChange} placeholder="colleague@example.com" required type="email" value={email} />
          </label>
          <p className="group-modal-note">Only people who already have a Taskio account can be invited. They’ll see an invitation in their dashboard and must accept before the shared workspace appears for them.</p>
          <footer className="task-modal-actions">
            <div className="task-modal-actions-end">
              <button className="dashboard-secondary-button" disabled={saving} onClick={onClose} type="button">Cancel</button>
              <button className="dashboard-primary-button" disabled={saving} type="submit">{saving ? 'Inviting…' : 'Send invitation'}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  )
}

function CreateWorkflowModal({ name, error, saving, onChange, onClose, onSubmit }) {
  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section aria-labelledby="workflow-create-title" aria-modal="true" className="task-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">New workflow</p>
            <h2 id="workflow-create-title">Create a workflow</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" disabled={saving} onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <form className="task-modal-form" onSubmit={onSubmit}>
          <label>
            <span>Workflow name</span>
            <input autoFocus maxLength={80} onChange={onChange} placeholder="For example, Product launch" required value={name} />
          </label>
          {error && <p className="workspace-create-error" role="alert">{error}</p>}
          <footer className="task-modal-actions">
            <div className="task-modal-actions-end">
              <button className="dashboard-secondary-button" disabled={saving} onClick={onClose} type="button">Cancel</button>
              <button className="dashboard-primary-button" disabled={saving || !name.trim()} type="submit">
                <Icon name="plus" size={16} /> {saving ? 'Creating…' : 'Create workflow'}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  )
}

function NotificationCenter({ notifications, unreadCount, isOpen, onToggle, onSelect, wrapperRef }) {
  return (
    <div className="sidebar-notifications" ref={wrapperRef}>
      <button
        aria-controls="notification-popover"
        aria-expanded={isOpen}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        className={`sidebar-notification-toggle${isOpen ? ' is-open' : ''}`}
        onClick={onToggle}
        type="button"
      >
        <Icon name="bell" size={17} />
        <span className="sidebar-notification-label">Notifications</span>
        {unreadCount > 0 && <span className="notification-unread-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {isOpen && (
        <section aria-label="Notifications" className="notification-popover" id="notification-popover">
          <header className="notification-popover-heading">
            <strong>Notifications</strong>
            {unreadCount > 0 && <span>{unreadCount} new</span>}
          </header>
          {notifications.length === 0
            ? <p className="notification-empty">You’re all caught up.</p>
            : (
              <div className="notification-feed">
                {notifications.map((notification) => (
                  <button
                    className={`notification-item${notification.is_read ? '' : ' is-unread'}`}
                    key={notification.id}
                    onClick={() => onSelect(notification)}
                    type="button"
                  >
                    <span className="notification-item-copy">
                      <span>{notification.message}</span>
                      <small>{notification.group_name} · {formatNotificationTime(notification.created_at)}</small>
                    </span>
                    {!notification.is_read && <span aria-label="Unread" className="notification-unread-dot" />}
                  </button>
                ))}
              </div>
            )}
        </section>
      )}
    </div>
  )
}

function GroupManageModal({ group, isAdmin, inviteEmail, selectedAdminId, saving, onInviteEmailChange, onInvite, onAdminChange, onTransfer, onClose }) {
  const otherMembers = group.members.filter((member) => member.id !== group.admin_id)

  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section aria-labelledby="group-manage-title" aria-modal="true" className="task-modal group-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">Group settings</p>
            <h2 id="group-manage-title">{group.name}</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" disabled={saving} onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        {isAdmin
          ? (
            <form className="group-invite-form" onSubmit={onInvite}>
              <label>
                <span>Invite an existing Taskio user</span>
                <div className="group-invite-input">
                  <input autoComplete="email" onChange={onInviteEmailChange} placeholder="colleague@example.com" required type="email" value={inviteEmail} />
                  <button className="dashboard-primary-button" disabled={saving} type="submit">{saving ? 'Sending…' : 'Invite'}</button>
                </div>
              </label>
              <small>They’ll see the invitation in their Taskio dashboard and must accept it to join.</small>
            </form>
          )
          : <p className="group-modal-note">Group admin: {group.admin_name}</p>}
        <div className="group-members-list">
          <h3>Members <span>{group.members.length}</span></h3>
          {group.members.map((member) => (
            <div className="group-member-row" key={member.id}>
              <span className="profile-avatar">{initials(member.name)}</span>
              <span className="group-member-copy"><strong>{member.name}</strong><small>{member.email}</small></span>
              {member.id === group.admin_id && <span className="group-role-badge">Admin</span>}
            </div>
          ))}
          {(group.pending_invitations || []).length > 0 && (
            <div className="group-pending-list">
              <h3>Awaiting acceptance <span>{group.pending_invitations.length}</span></h3>
              {group.pending_invitations.map((invite) => (
                <div className="group-pending-row" key={invite.id}>
                  <span>{invite.name}</span><small>{invite.email}</small><em>Pending</em>
                </div>
              ))}
            </div>
          )}
        </div>
        {isAdmin && otherMembers.length > 0 && (
          <form className="group-transfer-form" onSubmit={onTransfer}>
            <label>
              <span>Transfer group admin</span>
              <select onChange={onAdminChange} value={selectedAdminId}>
                <option value="">Select an accepted member</option>
                {otherMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </label>
            <button className="dashboard-secondary-button" disabled={saving || !selectedAdminId} type="submit">
              Transfer admin role
            </button>
          </form>
        )}
      </section>
    </div>
  )
}

function CollaboratorsModal({ group, onClose }) {
  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section aria-labelledby="collaborators-title" aria-modal="true" className="task-modal group-modal collaborators-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">{group.name}</p>
            <h2 id="collaborators-title">Collaborators</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <div aria-label="Collaborator names" className="group-members-list">
          {group.members.map((member) => (
            <div className="group-member-row" key={member.id}>
              <span className="profile-avatar">{initials(member.name)}</span>
              <span className="group-member-copy"><strong>{member.name}</strong></span>
              {member.id === group.admin_id && <span className="group-role-badge">Admin</span>}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function SpaceSettingsModal({ group, saving, onClose, onSave }) {
  const [name, setName] = useState(group.name)

  const submit = (event) => {
    event.preventDefault()
    onSave(name.trim())
  }

  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section aria-labelledby="space-settings-title" aria-modal="true" className="task-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">Software space · Team-managed</p>
            <h2 id="space-settings-title">Space settings</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" disabled={saving} onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <form className="task-modal-form" onSubmit={submit}>
          <label>
            <span>Space name</span>
            <input autoFocus maxLength={80} onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <footer className="task-modal-actions">
            <div className="task-modal-actions-end">
              <button className="dashboard-secondary-button" disabled={saving} onClick={onClose} type="button">Cancel</button>
              <button className="dashboard-primary-button" disabled={saving || !name.trim()} type="submit">{saving ? 'Saving…' : 'Save settings'}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  )
}

function SummaryTaskList({ tasks, emptyMessage, isArchived, canEditTask, onOpenTask, todayKey }) {
  if (tasks.length === 0) return <p className="summary-empty-state">{emptyMessage}</p>

  return (
    <div className="summary-task-list">
      {tasks.slice(0, 5).map((task) => (
        <button
          className="summary-task-row"
          disabled={isArchived || !canEditTask(task)}
          key={task.id}
          onClick={() => onOpenTask(task)}
          type="button"
        >
          <span className="summary-task-copy">
            <strong>{task.title}</strong>
            <small>{task.assignee?.name || (task.group_id ? 'Unassigned' : 'Personal task')}</small>
          </span>
          <span className={`summary-task-date${task.due_date < todayKey ? ' is-overdue' : ''}`}>{formatDueDate(task.due_date)}</span>
        </button>
      ))}
    </div>
  )
}

function WorkspaceSummaryView({
  workspaceName,
  workspaceKind,
  isArchived,
  tasks,
  taskStatusSummary,
  taskStatusColors,
  taskStatusGradient,
  prioritySummary,
  openTaskCount,
  doneCount,
  inProgressCount,
  reviewCount,
  overdueTasks,
  dueSoonTasks,
  noDueDateCount,
  assigneeSummary,
  completionRate,
  todayKey,
  canEditTask,
  onOpenTask,
}) {
  const maxPriorityCount = Math.max(1, ...prioritySummary.map((priority) => priority.count))
  const maxAssigneeCount = Math.max(1, ...assigneeSummary.map((assignee) => assignee.count))
  const [selectedAssigneeId, setSelectedAssigneeId] = useState(null)
  const selectedAssignee = assigneeSummary.find((assignee) => assignee.id === selectedAssigneeId) || null
  const selectedAssigneeTasks = selectedAssignee
    ? tasks.filter((task) => selectedAssignee.taskIds.includes(task.id))
      .sort((first, second) => columns.findIndex((column) => column.id === first.status) - columns.findIndex((column) => column.id === second.status))
    : []

  return (
    <section aria-label={`${workspaceKind} data`} className="workspace-summary-page">
      <div className="workspace-summary-metrics">
        <article className="workspace-summary-metric">
          <span className="summary-metric-icon metric-icon-blue"><Icon name="board" size={17} /></span>
          <div><small>Total tasks</small><strong>{tasks.length}</strong><span>Across every status</span></div>
        </article>
        <article className="workspace-summary-metric">
          <span className="summary-metric-icon metric-icon-green"><Icon name="check" size={17} /></span>
          <div><small>Completed</small><strong>{doneCount}</strong><span>{completionRate}% of all tasks</span></div>
        </article>
        <article className="workspace-summary-metric">
          <span className="summary-metric-icon metric-icon-violet"><Icon name="clock" size={17} /></span>
          <div><small>In progress</small><strong>{inProgressCount}</strong><span>{openTaskCount} open tasks total</span></div>
        </article>
        <article className="workspace-summary-metric">
          <span className="summary-metric-icon metric-icon-rose"><Icon name="alert" size={17} /></span>
          <div><small>Overdue</small><strong>{overdueTasks.length}</strong><span>Open tasks past due</span></div>
        </article>
      </div>

      <div className="workspace-summary-panels">
        <section aria-labelledby="summary-status-title" className="workspace-summary-panel">
          <header className="workspace-summary-panel-heading">
            <div><h2 id="summary-status-title">Task status</h2><p>{tasks.length} tasks in {workspaceName}</p></div>
            <span className="summary-panel-total">{tasks.length}</span>
          </header>
          <div className="summary-status-content">
            <div
              aria-label={`${tasks.length} total tasks. ${taskStatusSummary.map((status) => `${status.title} ${status.count}`).join(', ')}`}
              className="task-status-donut summary-status-donut"
              role="img"
              style={{ '--task-status-gradient': taskStatusGradient }}
            >
              <span>{tasks.length}</span>
            </div>
            <div className="task-status-summary-legend">
              {taskStatusSummary.map((status) => (
                <div className="task-status-legend-item" key={status.id}>
                  <i style={{ background: taskStatusColors[status.id] }} />
                  <span>{status.title}</span>
                  <strong>{status.count}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="summary-completion-track" aria-label={`${completionRate}% complete`}>
            <span style={{ width: `${completionRate}%` }} />
          </div>
        </section>

        <section aria-labelledby="summary-priority-title" className="workspace-summary-panel">
          <header className="workspace-summary-panel-heading">
            <div><h2 id="summary-priority-title">Open tasks by priority</h2><p>{openTaskCount} unfinished tasks</p></div>
          </header>
          <div className="summary-priority-list">
            {prioritySummary.map((priority) => (
              <div className="summary-priority-row" key={priority.id}>
                <span className={`summary-priority-dot priority-dot-${priority.id}`} />
                <span>{priority.title}</span>
                <div className="summary-priority-track"><i style={{ width: `${(priority.count / maxPriorityCount) * 100}%` }} /></div>
                <strong>{priority.count}</strong>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="summary-deadlines-title" className="workspace-summary-panel">
          <header className="workspace-summary-panel-heading">
            <div><h2 id="summary-deadlines-title">Deadlines</h2><p>{noDueDateCount} open {noDueDateCount === 1 ? 'task has' : 'tasks have'} no due date</p></div>
          </header>
          <div className="summary-deadline-columns">
            <div>
              <h3 className="summary-subheading">Overdue <strong>{overdueTasks.length}</strong></h3>
              <SummaryTaskList
                emptyMessage="No overdue tasks."
                isArchived={isArchived}
                canEditTask={canEditTask}
                onOpenTask={onOpenTask}
                tasks={overdueTasks}
                todayKey={todayKey}
              />
            </div>
            <div>
              <h3 className="summary-subheading">Due in the next 7 days <strong>{dueSoonTasks.length}</strong></h3>
              <SummaryTaskList
                emptyMessage="Nothing due in the next 7 days."
                isArchived={isArchived}
                canEditTask={canEditTask}
                onOpenTask={onOpenTask}
                tasks={dueSoonTasks}
                todayKey={todayKey}
              />
            </div>
          </div>
        </section>

        <section aria-labelledby="summary-workload-title" className="workspace-summary-panel">
          <header className="workspace-summary-panel-heading">
            <div><h2 id="summary-workload-title">Task workload</h2><p>{workspaceKind === 'Personal workspace' ? 'Tasks in your workspace' : 'Tasks by assignee'}</p></div>
          </header>
          {assigneeSummary.length > 0
            ? (
              <div className="summary-workload-list">
                {assigneeSummary.map((assignee) => (
                  <button
                    aria-label={`Show tasks for ${assignee.name}`}
                    aria-pressed={selectedAssigneeId === assignee.id}
                    className={`summary-workload-row${selectedAssigneeId === assignee.id ? ' is-selected' : ''}`}
                    key={assignee.id}
                    onClick={() => setSelectedAssigneeId((current) => current === assignee.id ? null : assignee.id)}
                    type="button"
                  >
                    <span className="summary-workload-avatar">{initials(assignee.name)}</span>
                    <span className="summary-workload-name">{assignee.name}</span>
                    <span className="summary-workload-track"><i style={{ width: `${(assignee.count / maxAssigneeCount) * 100}%` }} /></span>
                    <strong>{assignee.count}</strong>
                  </button>
                ))}
              </div>
            )
            : <p className="summary-empty-state">No tasks to report yet.</p>}
          {selectedAssignee && (
            <div aria-label={`Tasks for ${selectedAssignee.name}`} className="summary-assignee-tasks" role="region">
              <div className="summary-assignee-tasks-heading">
                <strong>Tasks for {selectedAssignee.name}</strong>
                <span>{selectedAssigneeTasks.length}</span>
              </div>
              {selectedAssigneeTasks.length > 0
                ? (
                  <div className="summary-assignee-task-list">
                    {selectedAssigneeTasks.map((task) => (
                      <div className="summary-assignee-task-row" key={task.id}>
                        <span className="summary-assignee-task-title">{task.title}</span>
                        <span className="summary-assignee-task-status">
                          <i style={{ background: taskStatusColors[task.status] }} />
                          {columns.find((column) => column.id === task.status)?.title || task.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )
                : <p className="summary-empty-state">No tasks assigned to this user.</p>}
            </div>
          )}
          {reviewCount > 0 && <p className="summary-review-note">{reviewCount} {reviewCount === 1 ? 'task is' : 'tasks are'} waiting for review.</p>}
        </section>
      </div>
    </section>
  )
}

function WorkspaceActionsMenu({
  workspaceName,
  workspaceType,
  isGroup,
  isGroupAdmin,
  isSpaceAdmin,
  isArchived,
  isStarred,
  selectedBackground,
  menuOpen,
  setMenuOpen,
  backgroundMenuOpen,
  setBackgroundMenuOpen,
  menuRef,
  onClose,
  onToggleStar,
  onAddPeople,
  onChangeBackground,
  onOpenSettings,
  onToggleArchive,
  onDelete,
}) {
  return (
    <div className="space-menu-container" ref={menuRef}>
      <button
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label={`Workspace actions for ${workspaceName}`}
        className={`space-menu-trigger${menuOpen ? ' is-open' : ''}`}
        onClick={() => {
          setMenuOpen((open) => !open)
          setBackgroundMenuOpen(false)
        }}
        type="button"
      >
        <Icon name="more" size={20} />
      </button>
      {menuOpen && (
        <div aria-label={`${workspaceName} workspace actions`} className="space-menu-popover" role="menu">
          <button className={`space-menu-item${isStarred ? ' is-starred' : ''}`} onClick={onToggleStar} role="menuitem" type="button">
            <Icon name="star" size={16} filled={isStarred} />
            {isStarred ? 'Remove from starred' : 'Add to starred'}
          </button>
          {!isArchived && (!isGroup || isGroupAdmin) && (
            <button className="space-menu-item" onClick={() => {
              onAddPeople()
              onClose()
            }} role="menuitem" type="button">
              <span className="space-menu-symbol" aria-hidden="true">＋</span>
              Add people
            </button>
          )}
          {!isArchived && isSpaceAdmin && (
            <div className="space-background-menu">
              <button
                aria-expanded={backgroundMenuOpen}
                className="space-menu-item"
                onClick={() => setBackgroundMenuOpen((open) => !open)}
                role="menuitem"
                type="button"
              >
                <span className="space-menu-symbol" aria-hidden="true">◒</span>
                Set space background
                <span className="space-menu-chevron">›</span>
              </button>
              {backgroundMenuOpen && (
                <div aria-label="Space background" className="space-background-options">
                  {[
                    ['plain', 'Plain'],
                    ['lavender', 'Lavender'],
                    ['mint', 'Mint'],
                    ['peach', 'Peach'],
                    ['blue', 'Blue'],
                  ].map(([color, label]) => (
                    <button
                      aria-checked={selectedBackground === color}
                      aria-label={label}
                      className={`space-background-swatch background-swatch-${color}${selectedBackground === color ? ' is-selected' : ''}`}
                      key={color}
                      onClick={() => onChangeBackground(color)}
                      role="menuitemradio"
                      title={label}
                      type="button"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
          {!isArchived && isSpaceAdmin && (
            <button className="space-menu-item" onClick={() => {
              onOpenSettings()
              onClose()
            }} role="menuitem" type="button">
              <span className="space-menu-symbol" aria-hidden="true">⚙</span>
              Space settings
            </button>
          )}
          {isSpaceAdmin && (
            <button className="space-menu-item" onClick={() => {
              onToggleArchive()
              onClose()
            }} role="menuitem" type="button">
              <span className="space-menu-symbol" aria-hidden="true">{isArchived ? '↩' : '▣'}</span>
              {isArchived ? 'Restore space' : 'Archive space'}
            </button>
          )}
          {isSpaceAdmin && (
            <button className="space-menu-item space-menu-item-danger" onClick={() => {
              onDelete()
              onClose()
            }} role="menuitem" type="button">
              <Icon name="trash" size={15} />
              Delete workspace
            </button>
          )}
          <div className="space-menu-footer">
            <span className="space-type-icon">{isGroup ? 'S' : 'P'}</span>
            <span>
              <strong>{workspaceType}</strong>
              <small>{isGroup ? 'Team-managed' : 'Private to you'}</small>
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

function DashboardPage({ initialView = 'board', routeWorkspace = '', onNavigate }) {
  const [view, setView] = useState(initialView)
  const [user, setUser] = useState(null)
  const [tasks, setTasks] = useState([])
  const [groups, setGroups] = useState([])
  const [personalWorkspace, setPersonalWorkspace] = useState(null)
  const [invitations, setInvitations] = useState([])
  const [notifications, setNotifications] = useState([])
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0)
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false)
  const [selectedGroupId, setSelectedGroupId] = useState(null)
  const [boardLoading, setBoardLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [draggingTaskId, setDraggingTaskId] = useState(null)
  const [toast, setToast] = useState(null)
  const [showAddCollaborator, setShowAddCollaborator] = useState(false)
  const [showCollaborators, setShowCollaborators] = useState(false)
  const [showCreateWorkflow, setShowCreateWorkflow] = useState(false)
  const [showGroupSettings, setShowGroupSettings] = useState(false)
  const [showSpaceSettings, setShowSpaceSettings] = useState(false)
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false)
  const [backgroundMenuOpen, setBackgroundMenuOpen] = useState(false)
  const [deleteConfirmation, setDeleteConfirmation] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [selectedAdminId, setSelectedAdminId] = useState('')
  const [groupSaving, setGroupSaving] = useState(false)
  const [spaceSaving, setSpaceSaving] = useState(false)
  const [workspaceCreating, setWorkspaceCreating] = useState(false)
  const [workspaceCreateError, setWorkspaceCreateError] = useState('')
  const [newWorkspaceName, setNewWorkspaceName] = useState('')
  const spaceMenuRef = useRef(null)
  const notificationsRef = useRef(null)

  const selectedGroup = groups.find((group) => group.id === selectedGroupId) || null
  const isGroupAdmin = Boolean(selectedGroup?.is_admin)
  const isSpaceAdmin = selectedGroup ? isGroupAdmin : Boolean(user)
  const isArchived = selectedGroup ? Boolean(selectedGroup.is_archived) : Boolean(personalWorkspace?.is_archived)
  const isSpaceStarred = selectedGroup ? Boolean(selectedGroup.is_starred) : Boolean(personalWorkspace?.is_starred)
  const activeGroups = groups.filter((group) => !group.is_archived)
    .sort((first, second) => Number(second.is_starred) - Number(first.is_starred) || first.name.localeCompare(second.name))
  const archivedGroups = groups.filter((group) => group.is_archived)
  const fallbackPersonalName = 'My tasks'
  const personalWorkspaceName = personalWorkspace?.name || fallbackPersonalName
  const favoriteGroups = activeGroups.filter((group) => group.is_starred)
  const isPersonalWorkspaceFavorite = Boolean(personalWorkspace && !personalWorkspace.is_archived && personalWorkspace.is_starred)
  const hasFavoriteWorkspaces = isPersonalWorkspaceFavorite || favoriteGroups.length > 0
  const personalWorkspaceBackground = personalWorkspace?.background || 'plain'
  const selectedSpaceBackground = selectedGroup?.background || personalWorkspaceBackground
  const taskContextQuery = selectedGroupId ? `?group_id=${selectedGroupId}` : ''

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      try {
        const { user: authenticatedUser } = await apiRequest('/api/user')

        if (!authenticatedUser) {
          window.location.replace('/login')
          return
        }

        const [{ groups: userGroups }, { invitations: userInvitations }, { space: personalSpace }] = await Promise.all([
          apiRequest('/api/groups'),
          apiRequest('/api/invitations'),
          apiRequest('/api/personal-workspace'),
        ])
        if (active) {
          setUser(authenticatedUser)
          setGroups(userGroups)
          setPersonalWorkspace(personalSpace)
          setInvitations(userInvitations)
          const requestedGroup = userGroups.find((group) => String(group.id) === routeWorkspace)
          setSelectedGroupId(routeWorkspace === 'personal' ? null : requestedGroup?.id
            || userGroups.find((group) => group.is_owner && !group.is_archived)?.id
            || userGroups.find((group) => group.is_starred && !group.is_archived)?.id
            || userGroups.find((group) => !group.is_archived)?.id
            || null)
        }
      } catch (error) {
        if (active) setLoadError(error.message)
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setView(initialView)
  }, [initialView])

  useEffect(() => {
    if (!routeWorkspace) return
    if (routeWorkspace === 'personal') {
      setSelectedGroupId((current) => (current === null ? current : null))
      return
    }

    const requestedGroup = groups.find((group) => String(group.id) === routeWorkspace)
    if (requestedGroup) {
      setSelectedGroupId((current) => (current === requestedGroup.id ? current : requestedGroup.id))
    }
  }, [groups, routeWorkspace])

  useEffect(() => {
    if (!user || loading) return undefined

    if (!selectedGroupId && !personalWorkspace) {
      setTasks([])
      setBoardLoading(false)
      return undefined
    }

    let active = true
    apiRequest(`/api/tasks${taskContextQuery}`)
      .then(({ tasks: userTasks }) => {
        if (active) setTasks(userTasks)
      })
      .catch((error) => {
        if (active) setLoadError(error.message)
      })
      .finally(() => {
        if (active) setBoardLoading(false)
      })

    return () => {
      active = false
    }
  }, [loading, personalWorkspace, selectedGroupId, taskContextQuery, user])

  useEffect(() => {
    if (!toast) return undefined

    const timeoutId = window.setTimeout(() => setToast(null), 6000)
    return () => window.clearTimeout(timeoutId)
  }, [toast])

  useEffect(() => {
    if (!user || loading) return undefined

    let active = true
    const refreshNotifications = async () => {
      try {
        const [{ notifications: latestNotifications, unread_count: unreadCount }, { invitations: latestInvitations }] = await Promise.all([
          apiRequest('/api/notifications'),
          apiRequest('/api/invitations'),
        ])
        if (active) {
          setNotifications(latestNotifications)
          setUnreadNotificationCount(unreadCount)
          setInvitations(latestInvitations)
        }
      } catch {
        // Keep the last known notification list if a background refresh fails.
      }
    }

    refreshNotifications()
    const intervalId = window.setInterval(refreshNotifications, 20000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [loading, user])

  useEffect(() => {
    if (!notificationPanelOpen) return undefined

    const closeNotifications = (event) => {
      if (event.key === 'Escape' || !notificationsRef.current?.contains(event.target)) {
        setNotificationPanelOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeNotifications)
    document.addEventListener('keydown', closeNotifications)
    return () => {
      document.removeEventListener('pointerdown', closeNotifications)
      document.removeEventListener('keydown', closeNotifications)
    }
  }, [notificationPanelOpen])

  useEffect(() => {
    if (!spaceMenuOpen) return undefined

    const closeOnOutsideClick = (event) => {
      if (!spaceMenuRef.current?.contains(event.target)) {
        setSpaceMenuOpen(false)
        setBackgroundMenuOpen(false)
      }
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setSpaceMenuOpen(false)
        setBackgroundMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [spaceMenuOpen])

  const notify = (message, type = 'error') => {
    setToast(message ? { message, type } : null)
  }

  const selectNotification = async (notification) => {
    setNotificationPanelOpen(false)
    if (!notification.is_read) {
      try {
        await ensureCsrfCookie()
        const { unread_count: unreadCount } = await apiRequest(`/api/notifications/${notification.id}/read`, { method: 'PATCH' })
        setNotifications((current) => current.map((item) => (
          item.id === notification.id ? { ...item, is_read: true } : item
        )))
        setUnreadNotificationCount(unreadCount)
      } catch (error) {
        notify(error.message)
      }
    }

    if (notification.type === 'invitation') {
      window.setTimeout(() => document.getElementById('group-invitations')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
      return
    }
    if (notification.group_id) switchWorkspace(notification.group_id)
  }

  const switchWorkspace = (groupId) => {
    if (groupId === selectedGroupId) return
    setLoadError('')
    setBoardLoading(true)
    setSpaceMenuOpen(false)
    setBackgroundMenuOpen(false)
    setDraft(null)
    setSelectedGroupId(groupId)
    onNavigate(dashboardUrl(view, groupId), true)
  }

  const dashboardUrl = (nextView, groupId = selectedGroupId) => {
    const path = nextView === 'summary' ? '/dashboard/summary' : '/dashboard'
    const workspaceQuery = groupId ? `group_id=${groupId}` : 'workspace=personal'
    return `${path}?${workspaceQuery}`
  }

  const navigateDashboardView = (event, nextView) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const nextUrl = dashboardUrl(nextView)
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) onNavigate(nextUrl)
    setView(nextView)
    setSpaceMenuOpen(false)
    setBackgroundMenuOpen(false)
    setDraft(null)
  }

  const closeSpaceMenu = () => {
    setSpaceMenuOpen(false)
    setBackgroundMenuOpen(false)
  }

  const updateWorkspaceSettings = async (updates) => {
    setSpaceSaving(true)

    try {
      await ensureCsrfCookie()
      const path = selectedGroup
        ? `/api/groups/${selectedGroup.id}/settings`
        : '/api/personal-workspace/settings'
      const { space } = await apiRequest(path, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
      if (selectedGroup) {
        setGroups((current) => current.map((group) => (group.id === space.id ? { ...group, ...space } : group)))
      } else {
        setPersonalWorkspace((current) => ({ ...current, ...space }))
      }
      setShowSpaceSettings(false)
      closeSpaceMenu()
      notify('Space settings saved.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setSpaceSaving(false)
    }
  }

  const toggleSpaceStar = async () => {
    try {
      await ensureCsrfCookie()
      const path = selectedGroup
        ? `/api/groups/${selectedGroup.id}/starred`
        : '/api/personal-workspace/starred'
      const { is_starred: isStarred } = await apiRequest(path, {
        method: 'PATCH',
        body: JSON.stringify({ starred: !isSpaceStarred }),
      })
      if (selectedGroup) {
        setGroups((current) => current.map((group) => (group.id === selectedGroup.id ? { ...group, is_starred: isStarred } : group)))
      } else {
        setPersonalWorkspace((current) => ({ ...current, is_starred: isStarred }))
      }
      closeSpaceMenu()
      notify(isStarred ? 'Space added to starred.' : 'Space removed from starred.', 'success')
    } catch (error) {
      notify(error.message)
    }
  }

  const changeSpaceBackground = async (background) => {
    await updateWorkspaceSettings({ background })
  }

  const toggleSpaceArchive = async (archived) => {
    setSpaceSaving(true)

    try {
      await ensureCsrfCookie()
      const path = selectedGroup
        ? `/api/groups/${selectedGroup.id}/archive`
        : '/api/personal-workspace/archive'
      await apiRequest(path, {
        method: 'PATCH',
        body: JSON.stringify({ archived }),
      })
      if (selectedGroup) {
        setGroups((current) => current.map((group) => (
          group.id === selectedGroup.id ? { ...group, is_archived: archived } : group
        )))
      } else {
        setPersonalWorkspace((current) => ({ ...current, is_archived: archived }))
      }
      setShowArchiveConfirm(false)
      closeSpaceMenu()
      if (archived && selectedGroup) {
        const nextGroup = groups.find((group) => group.id !== selectedGroup.id && !group.is_archived)
        setSelectedGroupId(nextGroup?.id || null)
        setBoardLoading(true)
      }
      notify(archived ? 'Space archived. Its tasks are read-only until it is restored.' : 'Space restored.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setSpaceSaving(false)
    }
  }

  const deleteSpace = async (event) => {
    event.preventDefault()
    const spaceName = selectedGroup?.name || personalWorkspaceName
    if (deleteConfirmation.trim() !== spaceName) return
    setSpaceSaving(true)

    try {
      await ensureCsrfCookie()
      if (selectedGroup) {
        await apiRequest(`/api/groups/${selectedGroup.id}`, { method: 'DELETE' })
        const remainingGroups = groups.filter((group) => group.id !== selectedGroup.id)
        const nextGroup = remainingGroups.find((group) => !group.is_archived) || remainingGroups[0] || null
        setGroups(remainingGroups)
        setSelectedGroupId(nextGroup?.id || null)
        setBoardLoading(Boolean(nextGroup || personalWorkspace))
        if (!nextGroup && !personalWorkspace) setTasks([])
        onNavigate(dashboardUrl('board', nextGroup?.id || null), true)
      } else {
        await apiRequest('/api/personal-workspace', { method: 'DELETE' })
        setTasks([])
        setPersonalWorkspace(null)
        const nextGroup = activeGroups[0] || groups[0] || null
        setSelectedGroupId(nextGroup?.id || null)
        setBoardLoading(Boolean(nextGroup))
        onNavigate(dashboardUrl('board', nextGroup?.id || null), true)
      }
      setLoadError('')
      setShowDeleteConfirm(false)
      setDeleteConfirmation('')
      closeSpaceMenu()
      notify('Workspace and its tasks were permanently deleted.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setSpaceSaving(false)
    }
  }

  const createWorkflow = async (event) => {
    event.preventDefault()
    const name = newWorkspaceName.trim()
    if (!name) return

    setWorkspaceCreating(true)
    setWorkspaceCreateError('')
    try {
      await ensureCsrfCookie()
      const { group } = await apiRequest('/api/groups', {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
      setGroups((current) => [...current.filter((item) => item.id !== group.id), group])
      setSelectedGroupId(group.id)
      setTasks([])
      setBoardLoading(true)
      setLoadError('')
      setWorkspaceCreateError('')
      setNewWorkspaceName('')
      setShowCreateWorkflow(false)
      onNavigate(dashboardUrl('board', group.id), true)
    } catch (error) {
      setWorkspaceCreateError(error.message)
    } finally {
      setWorkspaceCreating(false)
    }
  }

  const addCollaborator = async (event) => {
    event.preventDefault()
    setGroupSaving(true)

    try {
      await ensureCsrfCookie()
      const invitePath = selectedGroup
        ? `/api/groups/${selectedGroup.id}/invitations`
        : '/api/workspace/invitations'
      const { group } = await apiRequest(invitePath, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail.trim() }),
      })
      setGroups((current) => current.some((item) => item.id === group.id)
        ? current.map((item) => (item.id === group.id ? group : item))
        : [...current, group])
      switchWorkspace(group.id)
      setShowAddCollaborator(false)
      setInviteEmail('')
      notify('Invitation sent. They must accept it before joining.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setGroupSaving(false)
    }
  }

  const inviteMember = async (event) => {
    event.preventDefault()
    if (!selectedGroup) return

    setGroupSaving(true)

    try {
      await ensureCsrfCookie()
      const { group } = await apiRequest(`/api/groups/${selectedGroup.id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail.trim() }),
      })
      setGroups((current) => current.map((item) => (item.id === group.id ? group : item)))
      setInviteEmail('')
      notify('Invitation sent. They must accept it before joining.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setGroupSaving(false)
    }
  }

  const respondToInvitation = async (invitation, response) => {
    try {
      await ensureCsrfCookie()
      const result = await apiRequest(`/api/invitations/${invitation.id}/${response}`, { method: 'POST' })
      setInvitations((current) => current.filter((item) => item.id !== invitation.id))

      if (response === 'accept') {
        const { groups: userGroups } = await apiRequest('/api/groups')
        setGroups(userGroups)
        switchWorkspace(result.group_id)
        notify(`You joined ${invitation.group.name}.`, 'success')
      } else {
        notify('Invitation declined.', 'success')
      }
    } catch (error) {
      notify(error.message)
    }
  }

  const transferGroupAdmin = async (event) => {
    event.preventDefault()
    if (!selectedGroup || !selectedAdminId) return
    const newAdmin = selectedGroup.members.find((member) => member.id === Number(selectedAdminId))
    if (!newAdmin || !window.confirm(`Transfer admin to ${newAdmin.name}? You will become a regular member.`)) return

    setGroupSaving(true)

    try {
      await ensureCsrfCookie()
      const { group } = await apiRequest(`/api/groups/${selectedGroup.id}/admin`, {
        method: 'PUT',
        body: JSON.stringify({ user_id: Number(selectedAdminId) }),
      })
      setGroups((current) => current.map((item) => (item.id === group.id ? group : item)))
      setSelectedAdminId('')
      setShowGroupSettings(false)
      notify(`${newAdmin.name} is now the group admin.`, 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setGroupSaving(false)
    }
  }

  const filteredTasks = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    return tasks.filter((task) => {
      const matchesSearch = !normalizedSearch
        || [task.title, task.description, task.label].some((value) => value?.toLowerCase().includes(normalizedSearch))
      const matchesPriority = priorityFilter === 'all' || task.priority === priorityFilter

      return matchesSearch && matchesPriority
    })
  }, [priorityFilter, search, tasks])

  const taskStatusColors = {
    backlog: '#a5adbb',
    todo: '#5d80db',
    in_progress: '#8a6bd6',
    review: '#e5a84c',
    done: '#43ad7b',
  }
  const taskStatusSummary = columns.map((column) => ({
    ...column,
    count: tasks.filter((task) => task.status === column.id).length,
  }))
  const taskStatusGradient = (() => {
    if (!tasks.length) return 'conic-gradient(#e9ecf3 0deg 360deg)'

    let angle = 0
    const stops = taskStatusSummary.map((status) => {
      const start = angle
      angle += (status.count / tasks.length) * 360
      return `${taskStatusColors[status.id]} ${start}deg ${angle}deg`
    })

    return `conic-gradient(${stops.join(', ')})`
  })()
  const completedTasks = tasks.filter((task) => task.status === 'done')
  const openTasks = tasks.filter((task) => task.status !== 'done')
  const doneCount = completedTasks.length
  const inProgressCount = tasks.filter((task) => task.status === 'in_progress').length
  const reviewCount = tasks.filter((task) => task.status === 'review').length
  const completionRate = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayKey = localDateKey(today)
  const nextWeek = new Date(today)
  nextWeek.setDate(nextWeek.getDate() + 7)
  const nextWeekKey = localDateKey(nextWeek)
  const overdueTasks = openTasks
    .filter((task) => task.due_date && task.due_date < todayKey)
    .sort((first, second) => first.due_date.localeCompare(second.due_date))
  const dueSoonTasks = openTasks
    .filter((task) => task.due_date && task.due_date >= todayKey && task.due_date <= nextWeekKey)
    .sort((first, second) => first.due_date.localeCompare(second.due_date))
  const noDueDateCount = openTasks.filter((task) => !task.due_date).length
  const prioritySummary = priorities.map((priority) => ({
    ...priority,
    count: openTasks.filter((task) => task.priority === priority.id).length,
  }))
  const assigneeSummary = [...tasks.reduce((summary, task) => {
    const name = task.assignee?.name || (selectedGroup ? 'Unassigned' : user?.name || 'You')
    const key = task.assignee?.id ? `user-${task.assignee.id}` : name
    const current = summary.get(key) || { id: key, name, count: 0, taskIds: [] }
    current.count += 1
    current.taskIds.push(task.id)
    summary.set(key, current)
    return summary
  }, new Map()).values()].sort((first, second) => second.count - first.count || first.name.localeCompare(second.name))
  const workspaceName = selectedGroup?.name || personalWorkspaceName
  const workspaceKind = selectedGroup ? 'Group workspace' : 'Personal workspace'
  const canEditTask = (task) => !selectedGroupId
    || isGroupAdmin
    || Number(task.assignee_id) === Number(user?.id)
  const canMarkDone = !selectedGroupId || isGroupAdmin

  const openTaskForm = (task = null, status = 'todo') => {
    if (task && (isArchived || !canEditTask(task))) return

    setDraft(task
      ? { ...task, due_date: task.due_date || '', assignee_id: task.assignee_id || '' }
      : { ...emptyDraft, status })
  }

  const updateDraft = (event) => {
    const { name, value } = event.target
    setDraft((current) => ({ ...current, [name]: value }))
  }

  const saveTask = async (event) => {
    event.preventDefault()
    if (!draft) return

    setSaving(true)

    try {
      await ensureCsrfCookie()
      const payload = {
        title: draft.title.trim(),
        description: (draft.description || '').trim() || null,
        status: draft.status,
        priority: draft.priority,
        label: (draft.label || '').trim() || null,
        due_date: draft.due_date || null,
        ...(selectedGroupId ? { group_id: selectedGroupId } : {}),
        ...(isGroupAdmin ? { assignee_id: draft.assignee_id ? Number(draft.assignee_id) : null } : {}),
      }
      const response = await apiRequest(
        draft.id ? `/api/tasks/${draft.id}${taskContextQuery}` : '/api/tasks',
        {
          method: draft.id ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      )

      setTasks((current) => {
        const updated = draft.id
          ? current.map((task) => (task.id === response.task.id ? response.task : task))
          : [...current, response.task]

        return updated.sort((first, second) => first.position - second.position || first.id - second.id)
      })
      setDraft(null)
      notify(draft.id ? 'Task updated.' : 'Task created.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setSaving(false)
    }
  }

  const deleteTask = async () => {
    if (!draft?.id || !window.confirm(`Delete “${draft.title}”? This cannot be undone.`)) return

    setSaving(true)

    try {
      await ensureCsrfCookie()
      await apiRequest(`/api/tasks/${draft.id}${taskContextQuery}`, { method: 'DELETE' })
      setTasks((current) => current.filter((task) => task.id !== draft.id))
      setDraft(null)
      notify('Task deleted.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setSaving(false)
    }
  }

  const moveTask = async (taskId, status) => {
    const task = tasks.find((item) => item.id === taskId)
    if (!task || task.status === status || isArchived || !canEditTask(task) || (status === 'done' && !canMarkDone)) return

    const position = tasks
      .filter((item) => item.status === status)
      .reduce((highest, item) => Math.max(highest, item.position), -1) + 1

    try {
      const { task: updatedTask } = await apiRequest(`/api/tasks/${taskId}${taskContextQuery}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, position }),
      })
      setTasks((current) => current.map((item) => (item.id === taskId ? updatedTask : item)))
      notify(`Moved to ${columns.find((column) => column.id === status)?.title}.`, 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setDraggingTaskId(null)
    }
  }

  const logout = async () => {
    try {
      await ensureCsrfCookie()
      await apiRequest('/api/logout', { method: 'POST' })
      window.location.replace('/login?signed_out=1')
    } catch (error) {
      notify(error.message)
    }
  }

  const workspaceActionsMenu = (
    <WorkspaceActionsMenu
      backgroundMenuOpen={backgroundMenuOpen}
      isArchived={isArchived}
      isGroup={Boolean(selectedGroup)}
      isGroupAdmin={isGroupAdmin}
      isSpaceAdmin={isSpaceAdmin}
      isStarred={isSpaceStarred}
      menuOpen={spaceMenuOpen}
      menuRef={spaceMenuRef}
      onAddPeople={() => {
        if (selectedGroup) {
          setSelectedAdminId('')
          setShowGroupSettings(true)
        } else {
          setShowAddCollaborator(true)
        }
      }}
      onChangeBackground={changeSpaceBackground}
      onClose={closeSpaceMenu}
      onDelete={() => {
        setDeleteConfirmation('')
        setShowDeleteConfirm(true)
      }}
      onOpenSettings={() => setShowSpaceSettings(true)}
      onToggleArchive={() => {
        if (isArchived) toggleSpaceArchive(false)
        else setShowArchiveConfirm(true)
      }}
      onToggleStar={toggleSpaceStar}
      selectedBackground={selectedSpaceBackground}
      setBackgroundMenuOpen={setBackgroundMenuOpen}
      setMenuOpen={setSpaceMenuOpen}
      workspaceName={workspaceName}
      workspaceType={selectedGroup ? 'Software space' : 'Personal space'}
    />
  )

  if (loading || boardLoading) {
    return <main className="dashboard-loading"><span className="dashboard-spinner" />Loading your workspace…</main>
  }

  if (loadError) {
    return (
      <main className="dashboard-load-error">
        <p>{loadError}</p>
        <button className="dashboard-primary-button" onClick={() => window.location.reload()} type="button">Try again</button>
      </main>
    )
  }

  if (!user) return null

  if (!personalWorkspace && groups.length === 0) {
    return (
      <main className="workspace-empty-state">
        {toast && (
          <div aria-live={toast.type === 'error' ? 'assertive' : 'polite'} className={`dashboard-toast dashboard-toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
            <span>{toast.message}</span>
            <button aria-label="Dismiss notification" onClick={() => notify('')} type="button"><Icon name="close" size={16} /></button>
          </div>
        )}
        <header className="workspace-empty-topbar">
          <a aria-label="Taskio home" className="dashboard-brand" href="/"><img alt="Taskio" src={taskioLogo} /></a>
          <div className="workspace-empty-profile">
            <span className="profile-avatar">{initials(user.name)}</span>
            <span>{user.name}</span>
            <button aria-label="Sign out" className="dashboard-icon-button" onClick={logout} type="button"><Icon name="signOut" size={17} /></button>
          </div>
        </header>
        <section className="workspace-empty-card">
          <div aria-hidden="true" className="workspace-empty-icon"><Icon name="plus" size={24} /></div>
          <p className="dashboard-eyebrow">Workspace setup</p>
          <h1>No workflows yet</h1>
          <p>Create a workflow to start organizing your tasks.</p>
          <form onSubmit={createWorkflow}>
            <label htmlFor="new-workspace-name">Workflow name</label>
            <input
              autoFocus
              id="new-workspace-name"
              maxLength={80}
              onChange={(event) => setNewWorkspaceName(event.target.value)}
              placeholder="For example, Product launch"
              required
              value={newWorkspaceName}
            />
            {workspaceCreateError && <p className="workspace-create-error" role="alert">{workspaceCreateError}</p>}
            <button className="dashboard-primary-button" disabled={workspaceCreating || !newWorkspaceName.trim()} type="submit">
              <Icon name="plus" size={16} /> {workspaceCreating ? 'Creating…' : 'Create workflow'}
            </button>
          </form>
        </section>
      </main>
    )
  }

  return (
    <main className="dashboard-app">
      {toast && (
        <div aria-live={toast.type === 'error' ? 'assertive' : 'polite'} className={`dashboard-toast dashboard-toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
          <span>{toast.message}</span>
          <button aria-label="Dismiss notification" onClick={() => notify('')} type="button"><Icon name="close" size={16} /></button>
        </div>
      )}
      <aside className="dashboard-sidebar">
        <a aria-label="Taskio home" className="dashboard-brand" href="/">
          <img alt="Taskio" src={taskioLogo} />
        </a>
        <div className="workspace-switcher">
          <span className="workspace-avatar">T</span>
          <select
            aria-label="Select workspace"
            className="workspace-name"
            onChange={(event) => switchWorkspace(event.target.value ? Number(event.target.value) : null)}
            value={selectedGroupId || ''}
          >
            {personalWorkspace && (
              <option value="">{personalWorkspace.is_archived ? `${personalWorkspaceName} (archived)` : `${personalWorkspace.is_starred ? '★ ' : ''}${personalWorkspaceName}`}</option>
            )}
            {activeGroups.map((group) => <option key={group.id} value={group.id}>{group.is_starred ? '★ ' : ''}{group.name}</option>)}
            {archivedGroups.map((group) => <option key={group.id} value={group.id}>{group.name} (archived)</option>)}
          </select>
          <span aria-hidden="true" className="workspace-chevron">⌄</span>
        </div>
        <nav aria-label="Workspace navigation" className="dashboard-nav">
          <span className="dashboard-nav-label">Workspace</span>
          <a
            aria-current={view === 'board' ? 'page' : undefined}
            className={`dashboard-nav-item${view === 'board' ? ' is-active' : ''}`}
            href={dashboardUrl('board')}
            onClick={(event) => navigateDashboardView(event, 'board')}
          >
            <Icon name="board" /> Board
          </a>
          <a
            aria-current={view === 'summary' ? 'page' : undefined}
            className={`dashboard-nav-item${view === 'summary' ? ' is-active' : ''}`}
            href={dashboardUrl('summary')}
            onClick={(event) => navigateDashboardView(event, 'summary')}
          >
            <Icon name="chart" /> Summary
          </a>
        </nav>
        <section className="sidebar-board-list">
          <div aria-label="Favorite workspaces" className="sidebar-favorites-list" role="group">
            <div className="sidebar-list-heading"><span>Favorites</span></div>
            {isPersonalWorkspaceFavorite && (
              <button
                aria-current={!selectedGroupId ? 'page' : undefined}
                className={`sidebar-board-current${!selectedGroupId ? ' is-selected' : ''}`}
                onClick={() => switchWorkspace(null)}
                type="button"
              >
                <span className="board-color-dot is-starred" />
                <span>{personalWorkspaceName}</span>
              </button>
            )}
            {favoriteGroups.map((group) => (
              <button
                aria-current={selectedGroupId === group.id ? 'page' : undefined}
                className={`sidebar-board-current${selectedGroupId === group.id ? ' is-selected' : ''}`}
                key={group.id}
                onClick={() => switchWorkspace(group.id)}
                type="button"
              >
                <span className="board-color-dot group-color-dot is-starred" />
                <span>{group.name}</span>
              </button>
            ))}
            {!hasFavoriteWorkspaces && <p className="sidebar-favorites-empty">Star a workspace to pin it here.</p>}
          </div>
          <div className="sidebar-list-heading">
            <span>Workspaces</span>
            <button
              aria-label="Create workflow"
              className="sidebar-create-group"
              onClick={() => {
                setWorkspaceCreateError('')
                setNewWorkspaceName('')
                setShowCreateWorkflow(true)
              }}
              title="Create workflow"
              type="button"
            >
              <Icon name="plus" size={15} />
            </button>
          </div>
          {personalWorkspace && !personalWorkspace.is_archived && (
            <button
              aria-current={!selectedGroupId ? 'page' : undefined}
              className={`sidebar-board-current${!selectedGroupId ? ' is-selected' : ''}`}
              onClick={() => switchWorkspace(null)}
              type="button"
            >
              <span className={`board-color-dot${personalWorkspace?.is_starred ? ' is-starred' : ''}`} />
              <span>{personalWorkspaceName}</span>
            </button>
          )}
          {activeGroups.map((group) => (
            <button
              aria-current={selectedGroupId === group.id ? 'page' : undefined}
              className={`sidebar-board-current${selectedGroupId === group.id ? ' is-selected' : ''}`}
              key={group.id}
              onClick={() => switchWorkspace(group.id)}
              type="button"
            >
              <span className={`board-color-dot group-color-dot${group.is_starred ? ' is-starred' : ''}`} />
              <span>{group.name}</span>
            </button>
          ))}
          {(archivedGroups.length > 0 || personalWorkspace?.is_archived) && (
            <div className="sidebar-archived-list">
              <span className="sidebar-archived-heading">Archived spaces</span>
              {personalWorkspace?.is_archived && (
                <button
                  aria-current={!selectedGroupId ? 'page' : undefined}
                  className={`sidebar-board-current${!selectedGroupId ? ' is-selected' : ''}`}
                  onClick={() => switchWorkspace(null)}
                  type="button"
                >
                  <span className="board-color-dot is-archived" />
                  <span>{personalWorkspaceName}</span>
                </button>
              )}
              {archivedGroups.map((group) => (
                <button
                  aria-current={selectedGroupId === group.id ? 'page' : undefined}
                  className={`sidebar-board-current${selectedGroupId === group.id ? ' is-selected' : ''}`}
                  key={group.id}
                  onClick={() => switchWorkspace(group.id)}
                  type="button"
                >
                  <span className="board-color-dot group-color-dot is-archived" />
                  <span>{group.name}</span>
                </button>
              ))}
            </div>
          )}
        </section>
        <div className="dashboard-sidebar-spacer" />
        <NotificationCenter
          isOpen={notificationPanelOpen}
          notifications={notifications}
          onSelect={selectNotification}
          onToggle={() => setNotificationPanelOpen((current) => !current)}
          unreadCount={unreadNotificationCount}
          wrapperRef={notificationsRef}
        />
        <div className="dashboard-profile">
          <span className="profile-avatar">{initials(user.name)}</span>
          <span className="profile-copy">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </span>
          <button aria-label="Sign out" className="dashboard-icon-button profile-logout" onClick={logout} type="button">
            <Icon name="signOut" size={17} />
          </button>
        </div>
      </aside>

      <section className={`dashboard-main space-background-${selectedSpaceBackground}`}>
        <header className="dashboard-topbar">
          <div className="dashboard-breadcrumbs">
            <span>Workspace</span><b>/</b><strong>{workspaceName}</strong><b>/</b><strong>{view === 'summary' ? 'Summary' : 'Board'}</strong>
          </div>
          <span className="dashboard-online-indicator"><i /> {isArchived ? 'Archived · read-only' : selectedGroup ? 'Group workspace' : 'Personal workspace'}</span>
        </header>

        <div className="dashboard-content">
          {invitations.length > 0 && (
            <section aria-label="Group invitations" className="group-invitations" id="group-invitations">
              <div>
                <p className="dashboard-eyebrow">You’re invited</p>
                <h2>Join a group workspace</h2>
              </div>
              {invitations.map((invitation) => (
                <article className="group-invitation-card" key={invitation.id}>
                  <span><strong>{invitation.group.name}</strong><small>Invited by {invitation.inviter.name}</small></span>
                  <div>
                    <button className="dashboard-secondary-button" onClick={() => respondToInvitation(invitation, 'decline')} type="button">Decline</button>
                    <button className="dashboard-primary-button" onClick={() => respondToInvitation(invitation, 'accept')} type="button">Accept</button>
                  </div>
                </article>
              ))}
            </section>
          )}
          {isArchived && (
            <div className="archived-space-notice" role="status">
              <strong>This space is archived and read-only.</strong>
              <span>{isSpaceAdmin ? 'Restore it from the space menu to resume work.' : 'Ask the space admin to restore it to resume work.'}</span>
            </div>
          )}
          <section className="dashboard-heading">
            <div>
              <p className="dashboard-eyebrow">{view === 'summary' ? 'Workspace summary' : selectedGroup ? 'Group board' : 'Personal board'}</p>
              <h1>{workspaceName}</h1>
              <p className="dashboard-subtitle">
                {view === 'summary'
                  ? 'A snapshot of tasks, deadlines, and workload for this workspace.'
                  : selectedGroup ? 'Work together and keep every task moving.' : 'A clear view of what’s moving and what needs attention.'}
              </p>
            </div>
            {selectedGroup && (
              <button
                aria-expanded={showCollaborators}
                aria-haspopup="dialog"
                aria-label={`View all ${selectedGroup.members.length} collaborators`}
                className="group-collaborators"
                onClick={() => setShowCollaborators(true)}
                type="button"
              >
                <div className="group-collaborator-avatars">
                  {selectedGroup.members.slice(0, 5).map((member) => (
                    <span className="group-collaborator-avatar" key={member.id} title={member.name}>{initials(member.name)}</span>
                  ))}
                  {selectedGroup.members.length > 5 && <span className="group-collaborator-overflow">+{selectedGroup.members.length - 5}</span>}
                </div>
                <small>{selectedGroup.members.length} {selectedGroup.members.length === 1 ? 'collaborator' : 'collaborators'}</small>
              </button>
            )}
          </section>

          {view === 'summary'
            ? (
              <WorkspaceSummaryView
                assigneeSummary={assigneeSummary}
                completionRate={completionRate}
                doneCount={doneCount}
                dueSoonTasks={dueSoonTasks}
                inProgressCount={inProgressCount}
                isArchived={isArchived}
                noDueDateCount={noDueDateCount}
                onOpenTask={openTaskForm}
                canEditTask={canEditTask}
                openTaskCount={openTasks.length}
                overdueTasks={overdueTasks}
                prioritySummary={prioritySummary}
                reviewCount={reviewCount}
                taskStatusColors={taskStatusColors}
                taskStatusGradient={taskStatusGradient}
                taskStatusSummary={taskStatusSummary}
                tasks={tasks}
                todayKey={todayKey}
                workspaceKind={workspaceKind}
                workspaceName={workspaceName}
              />
            )
            : (
              <>
          <section className="board-toolbar">
            <label className="board-search">
              <Icon name="search" size={17} />
              <input
                aria-label="Search tasks"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks…"
                type="search"
                value={search}
              />
              {search && <button aria-label="Clear search" onClick={() => setSearch('')} type="button"><Icon name="close" size={15} /></button>}
            </label>
            <label className="priority-filter">
              <span>Priority</span>
              <select aria-label="Filter by priority" onChange={(event) => setPriorityFilter(event.target.value)} value={priorityFilter}>
                <option value="all">All priorities</option>
                {priorities.map((priority) => <option key={priority.id} value={priority.id}>{priority.title}</option>)}
              </select>
            </label>
            {workspaceActionsMenu}
            <button className="dashboard-primary-button add-task-button" disabled={isArchived} onClick={() => openTaskForm()} type="button">
              <Icon name="plus" size={17} /> Add task
            </button>
          </section>

          <div className="board-hint">
            <span>Drag a card to another column to update its status.</span>
            {(search || priorityFilter !== 'all') && <span>{filteredTasks.length} matching {filteredTasks.length === 1 ? 'task' : 'tasks'}</span>}
          </div>

          <section aria-label="Kanban board" className="kanban-board">
            {columns.map((column) => {
              const columnTasks = filteredTasks
                .filter((task) => task.status === column.id)
                .sort((first, second) => first.position - second.position || first.id - second.id)

              return (
                <section
                  aria-label={`${column.title}, ${columnTasks.length} tasks`}
                  className={`kanban-column column-${column.tone}`}
                  key={column.id}
                  onDragOver={(event) => {
                    if (!isArchived && (column.id !== 'done' || canMarkDone)) event.preventDefault()
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    const taskId = Number(event.dataTransfer.getData('text/plain'))
                    if (taskId && !isArchived && (column.id !== 'done' || canMarkDone)) moveTask(taskId, column.id)
                  }}
                >
                  <header className="kanban-column-header">
                    <span className={`column-status-dot status-${column.tone}`} />
                    <h2>{column.title}</h2>
                    <span className="column-task-count">{columnTasks.length}</span>
                    {(column.id !== 'done' || canMarkDone) && (
                      <button aria-label={`Add task to ${column.title}`} className="column-add-button" disabled={isArchived} onClick={() => openTaskForm(null, column.id)} type="button">
                        <Icon name="plus" size={16} />
                      </button>
                    )}
                  </header>
                  <div className="kanban-column-cards">
                    {columnTasks.map((task) => (
                      <TaskCard
                        isDragging={draggingTaskId === task.id}
                        key={task.id}
                        onDragEnd={() => setDraggingTaskId(null)}
                        readOnly={isArchived}
                        canEdit={canEditTask(task)}
                        onDragStart={(event, draggedTask) => {
                          event.dataTransfer.setData('text/plain', String(draggedTask.id))
                          event.dataTransfer.effectAllowed = 'move'
                          setDraggingTaskId(draggedTask.id)
                        }}
                        onEdit={openTaskForm}
                        task={task}
                      />
                    ))}
                    {columnTasks.length === 0 && (
                      <div className="column-empty-state">
                        {search || priorityFilter !== 'all'
                          ? 'No matching tasks'
                          : isArchived
                            ? 'Archived column'
                            : column.id === 'done' && !canMarkDone
                              ? 'Only admins can move tasks here'
                              : 'Drop a task here'}
                      </div>
                    )}
                  </div>
                  {(column.id !== 'done' || canMarkDone) && (
                    <button className="column-add-task" disabled={isArchived} onClick={() => openTaskForm(null, column.id)} type="button">
                      <Icon name="plus" size={16} /> Add task
                    </button>
                  )}
                </section>
              )
            })}
          </section>
              </>
            )}
        </div>
      </section>
      {draft && (
        <TaskModal
          allowAssignment={Boolean(selectedGroupId && isGroupAdmin)}
          autoAssignToUser={Boolean(selectedGroupId && !isGroupAdmin)}
          canMarkDone={canMarkDone}
          canDeleteTask={Boolean(!selectedGroupId || isGroupAdmin || Number(draft.assignee_id) === Number(user.id))}
          members={selectedGroup?.members || []}
          onClose={() => setDraft(null)}
          onDelete={deleteTask}
          onSave={saveTask}
          saving={saving}
          task={{ ...draft, onChange: updateDraft }}
        />
      )}
      {showAddCollaborator && (
        <AddCollaboratorModal
          email={inviteEmail}
          onChange={(event) => setInviteEmail(event.target.value)}
          onClose={() => setShowAddCollaborator(false)}
          onSubmit={addCollaborator}
          saving={groupSaving}
        />
      )}
      {showCreateWorkflow && (
        <CreateWorkflowModal
          error={workspaceCreateError}
          name={newWorkspaceName}
          onChange={(event) => setNewWorkspaceName(event.target.value)}
          onClose={() => {
            if (!workspaceCreating) setShowCreateWorkflow(false)
          }}
          onSubmit={createWorkflow}
          saving={workspaceCreating}
        />
      )}
      {showGroupSettings && selectedGroup && (
        <GroupManageModal
          group={selectedGroup}
          isAdmin={isGroupAdmin}
          inviteEmail={inviteEmail}
          onAdminChange={(event) => setSelectedAdminId(event.target.value)}
          onClose={() => setShowGroupSettings(false)}
          onInvite={inviteMember}
          onInviteEmailChange={(event) => setInviteEmail(event.target.value)}
          onTransfer={transferGroupAdmin}
          saving={groupSaving}
          selectedAdminId={selectedAdminId}
        />
      )}
      {showCollaborators && selectedGroup && (
        <CollaboratorsModal group={selectedGroup} onClose={() => setShowCollaborators(false)} />
      )}
      {showSpaceSettings && isSpaceAdmin && (
        <SpaceSettingsModal
          group={{ name: selectedGroup?.name || personalWorkspaceName }}
          onClose={() => setShowSpaceSettings(false)}
          onSave={(name) => updateWorkspaceSettings({ name })}
          saving={spaceSaving}
        />
      )}
      {showArchiveConfirm && (
        <div className="task-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !spaceSaving) setShowArchiveConfirm(false)
        }}>
          <section aria-labelledby="archive-space-title" aria-modal="true" className="task-modal" role="dialog">
            <header className="task-modal-header">
              <div><p className="dashboard-eyebrow">Archive space</p><h2 id="archive-space-title">Archive “{selectedGroup?.name || personalWorkspaceName}”?</h2></div>
              <button aria-label="Close dialog" className="dashboard-icon-button" disabled={spaceSaving} onClick={() => setShowArchiveConfirm(false)} type="button"><Icon name="close" /></button>
            </header>
            <p className="group-modal-note">
              {selectedGroup
                ? 'The space will move to Archived spaces and become read-only for everyone. Its tasks and members are kept. You can restore it later from the space menu.'
                : 'Your personal workspace will move to Archived spaces and become read-only. Its tasks are kept until you restore or delete the workspace.'}
            </p>
            <footer className="task-modal-actions">
              <div className="task-modal-actions-end">
                <button className="dashboard-secondary-button" disabled={spaceSaving} onClick={() => setShowArchiveConfirm(false)} type="button">Cancel</button>
                <button className="dashboard-primary-button" disabled={spaceSaving} onClick={() => toggleSpaceArchive(true)} type="button">{spaceSaving ? 'Archiving…' : 'Archive space'}</button>
              </div>
            </footer>
          </section>
        </div>
      )}
      {showDeleteConfirm && (
        <div className="task-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !spaceSaving) setShowDeleteConfirm(false)
        }}>
          <section aria-labelledby="delete-space-title" aria-modal="true" className="task-modal" role="dialog">
            <header className="task-modal-header">
              <div><p className="dashboard-eyebrow">Permanent deletion</p><h2 id="delete-space-title">Delete “{selectedGroup?.name || personalWorkspaceName}”?</h2></div>
              <button aria-label="Close dialog" className="dashboard-icon-button" disabled={spaceSaving} onClick={() => setShowDeleteConfirm(false)} type="button"><Icon name="close" /></button>
            </header>
            <p className="space-delete-warning">
              {selectedGroup
                ? 'This permanently deletes the workspace, its tasks, and member access. This action cannot be undone.'
                : 'This permanently deletes your personal workspace and all its tasks. You can create a new workspace afterward.'}
            </p>
            <form className="task-modal-form" onSubmit={deleteSpace}>
              <label>
                <span>Type <strong>{selectedGroup?.name || personalWorkspaceName}</strong> to confirm</span>
                <input autoComplete="off" autoFocus onChange={(event) => setDeleteConfirmation(event.target.value)} value={deleteConfirmation} />
              </label>
              <footer className="task-modal-actions">
                <div className="task-modal-actions-end">
                  <button className="dashboard-secondary-button" disabled={spaceSaving} onClick={() => setShowDeleteConfirm(false)} type="button">Cancel</button>
                  <button className="dashboard-danger-button" disabled={spaceSaving || deleteConfirmation.trim() !== (selectedGroup?.name || personalWorkspaceName)} type="submit">{spaceSaving ? 'Deleting…' : 'Delete workspace permanently'}</button>
                </div>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

export default DashboardPage
