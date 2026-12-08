import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import taskioLogo from './assets/logo.png'
import { API_BASE_URL, apiRequest, ensureCsrfCookie } from './lib/api'
import LanguageToggle from './LanguageToggle.jsx'
import { translate } from './i18n.js'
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
  chevronDown: <path d="m7 10 5 5 5-5" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  close: <path d="m18 6-12 12M6 6l12 12" />,
  download: <><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M5 17v3h14v-3" /></>,
  file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 14h8m-8 4h8" /></>,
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

function ProfileAvatar({ user, className = 'profile-avatar', title }) {
  return (
    <span aria-hidden="true" className={className} title={title}>
      {user.avatar_url ? <img alt="" className="avatar-image" src={user.avatar_url} /> : initials(user.name)}
    </span>
  )
}

function formatDueDate(value, language = 'en') {
  if (!value) return translate(language, 'No due date')

  return new Date(`${value}T00:00:00`).toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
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

function startOfWeek(date) {
  const monday = new Date(date)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return monday
}

function getWeekDays(weekStart, language) {
  const locale = language === 'fr' ? 'fr-FR' : 'en-US'
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart)
    date.setDate(date.getDate() + index)

    return {
      date,
      key: localDateKey(date),
      weekday: date.toLocaleDateString(locale, { weekday: 'short' }),
      month: date.toLocaleDateString(locale, { month: 'short' }),
      day: date.getDate(),
    }
  })
}

function formatWeekRange(weekDays, language) {
  if (!weekDays.length) return ''

  const first = weekDays[0].date
  const last = weekDays[weekDays.length - 1].date
  const sameYear = first.getFullYear() === last.getFullYear()
  const locale = language === 'fr' ? 'fr-FR' : 'en-US'
  const startLabel = first.toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
    ...(!sameYear ? { year: 'numeric' } : {}),
  })
  const endLabel = last.toLocaleDateString(locale, {
    month: first.getMonth() === last.getMonth() ? undefined : 'short',
    day: 'numeric',
    ...(!sameYear ? { year: 'numeric' } : {}),
  })

  return `${startLabel} – ${endLabel}${sameYear ? `, ${last.getFullYear()}` : ''}`
}

function WeeklySchedule({ days, tasks, todayKey, isArchived, canEditTask, onOpenTask, onAddTask, language }) {
  const t = (text) => translate(language, text)
  const tasksByDate = tasks.reduce((grouped, task) => {
    if (!task.due_date) return grouped
    grouped[task.due_date] ||= []
    grouped[task.due_date].push(task)
    return grouped
  }, {})
  const weekTaskCount = days.reduce((count, day) => count + (tasksByDate[day.key]?.length || 0), 0)

  return (
    <section aria-label={t('Weekly schedule')} className="weekly-schedule">
      <header className="weekly-schedule-header">
        <div>
          <p className="dashboard-eyebrow">{t('Deadlines')}</p>
          <h2>{t('Tasks due this week')}</h2>
          <p>{weekTaskCount} {t(weekTaskCount === 1 ? 'task scheduled' : 'tasks scheduled')}</p>
        </div>
        <div aria-label={t('Week schedule')} className="weekly-schedule-legend">
          <span><i className="schedule-legend-dot schedule-legend-todo" /> {t('Open tasks')}</span>
          <span><i className="schedule-legend-dot schedule-legend-done" /> {t('Completed tasks')}</span>
        </div>
      </header>
      <div className="weekly-schedule-scroll">
        <div className="weekly-schedule-grid">
          {days.map((day) => {
            const dayTasks = (tasksByDate[day.key] || []).slice().sort((first, second) => (
              first.position - second.position || first.id - second.id
            ))
            const isToday = day.key === todayKey

            return (
              <section aria-label={`${day.weekday} ${day.day} ${day.month}: ${dayTasks.length} ${t('tasks')}`} className={`schedule-day${isToday ? ' is-today' : ''}`} key={day.key}>
                <header className="schedule-day-header">
                  <span>{day.weekday}</span>
                  <strong>{day.day}</strong>
                  <small>{day.month}</small>
                </header>
                <div className="schedule-day-tasks">
                  {dayTasks.map((task) => {
                    const isEditable = !isArchived && canEditTask(task)

                    return (
                      <article className={`schedule-task schedule-task-${task.status}`} key={task.id}>
                        {isEditable
                          ? <button aria-label={`${t('Edit')} ${task.title}`} className="schedule-task-open" onClick={() => onOpenTask(task)} type="button">{task.title}</button>
                          : <strong className="schedule-task-title">{task.title}</strong>}
                        <div className="schedule-task-meta">
                          <span className={`schedule-task-status status-${columns.find((column) => column.id === task.status)?.tone || 'slate'}`}>
                            {translate(language, columns.find((column) => column.id === task.status)?.title || task.status)}
                          </span>
                          <span className={`schedule-task-priority priority-${task.priority}`}>{translate(language, priorities.find((priority) => priority.id === task.priority)?.title || task.priority)}</span>
                        </div>
                        {task.assignee?.name && <ProfileAvatar className="schedule-task-assignee" user={task.assignee} />}
                      </article>
                    )
                  })}
                </div>
                {!isArchived && (
                  <button aria-label={`${t('Add task due')} ${day.day} ${day.month}`} className="schedule-add-task" onClick={() => onAddTask(day.key)} type="button">
                    <Icon name="plus" size={14} /> {t('Add task')}
                  </button>
                )}
              </section>
            )
          })}
        </div>
      </div>
      {weekTaskCount === 0 && (
        <p className="weekly-schedule-empty">{t('No tasks are due this week. Add a task to a day or set a due date from the task board.')}</p>
      )}
    </section>
  )
}

function PriorityFilter({ value, onChange, language }) {
  const t = (text) => translate(language, text)
  const [isOpen, setIsOpen] = useState(false)
  const filterRef = useRef(null)
  const triggerRef = useRef(null)
  const selectedOption = priorities.find((priority) => priority.id === value)
    || { id: 'all', title: 'All priorities' }
  const options = [{ id: 'all', title: 'All priorities' }, ...priorities]

  useEffect(() => {
    if (!isOpen) return undefined

    const closeOnOutsideClick = (event) => {
      if (!filterRef.current?.contains(event.target)) setIsOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isOpen])

  const selectOption = (option) => {
    onChange(option.id)
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div aria-label={t('Filter tasks by priority')} className="priority-filter">
      <span>{t('Priority')}</span>
      <div className="priority-filter-control" ref={filterRef}>
        <button
          aria-expanded={isOpen}
          aria-controls="priority-filter-options"
          aria-label={`${t('Priority')}: ${t(selectedOption.title)}`}
          className={`priority-filter-trigger${isOpen ? ' is-open' : ''}`}
          onClick={() => setIsOpen((open) => !open)}
          ref={triggerRef}
          type="button"
        >
          <span>{t(selectedOption.title)}</span>
          <Icon name="chevronDown" size={14} />
        </button>
        {isOpen && (
          <div aria-label={t('Priority options')} className="priority-filter-menu" id="priority-filter-options" role="group">
            {options.map((option) => (
              <button
                aria-pressed={value === option.id}
                className={`priority-filter-option${value === option.id ? ' is-selected' : ''}`}
                key={option.id}
                onClick={() => selectOption(option)}
                type="button"
              >
                <i className={`priority-filter-option-dot priority-filter-dot-${option.id}`} />
                <span>{t(option.title)}</span>
                {value === option.id && <Icon name="check" size={15} />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function TaskCard({ task, onEdit, onDragStart, onDragEnd, isDragging, readOnly, canEdit, language }) {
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
          : <span className="task-label task-label-empty">{translate(language, 'Task')}</span>}
        {!readOnly && canEdit && (
          <button
            aria-label={`${translate(language, 'Edit')} ${task.title}`}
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
        <span className={`task-priority priority-${task.priority}`}>{translate(language, priorities.find((priority) => priority.id === task.priority)?.title || task.priority)}</span>
        <span className={`task-due${isOverdue ? ' is-overdue' : ''}`} title={task.due_date || translate(language, 'No due date')}>
          <Icon name="calendar" size={14} />
          {formatDueDate(task.due_date, language)}
        </span>
        {assignee
          ? <ProfileAvatar className="task-assignee" user={assignee} />
          : <span className="task-assignee task-assignee-empty">—</span>}
      </div>
    </article>
  )
}

function TaskModal({ task, members, allowAssignment, autoAssignToUser, canDeleteTask, canMarkDone, requiresReviewJustification, saving, onClose, onDelete, onSave, onAttachmentsChange, onPendingFilesChange, language }) {
  const t = (text) => translate(language, text)
  const isEditing = Boolean(task.id)

  return (
    <div
      className="task-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <section aria-labelledby="task-modal-title" aria-modal="true" className="task-modal task-editor-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">{t(isEditing ? 'Task details' : 'New task')}</p>
            <h2 id="task-modal-title">{t(isEditing ? 'Edit task' : 'Create a task')}</h2>
          </div>
          <button aria-label={t('Close dialog')} className="dashboard-icon-button" disabled={saving} onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <form className="task-modal-form" onSubmit={onSave}>
          <label>
            <span>{t('Task name')}</span>
            <input autoFocus maxLength={120} name="title" onChange={task.onChange} required value={task.title} />
          </label>
          <label>
            <span>{t('Description')} <small>{t('Optional')}</small></span>
            <textarea maxLength={2000} name="description" onChange={task.onChange} rows={4} value={task.description || ''} />
          </label>
          {task.initial_review_justification && (
            <aside aria-label={t('Review feedback')} className="task-review-justification">
              <strong>{t('Review feedback')}</strong>
              <p>{task.initial_review_justification}</p>
            </aside>
          )}
          <div className="task-form-grid">
            <label>
              <span>{t('Status')}</span>
              <select name="status" onChange={task.onChange} value={task.status}>
                {columns
                  .filter((column) => column.id !== 'done' || canMarkDone || task.status === 'done')
                  .map((column) => <option key={column.id} value={column.id}>{t(column.title)}</option>)}
              </select>
            </label>
            <label>
              <span>{t('Priority')}</span>
              <select name="priority" onChange={task.onChange} value={task.priority}>
                {priorities.map((priority) => <option key={priority.id} value={priority.id}>{t(priority.title)}</option>)}
              </select>
            </label>
          </div>
          {requiresReviewJustification && (
            <label>
              <span>{t('Why are you returning this task to To do?')}</span>
              <textarea
                maxLength={120}
                name="review_justification"
                onChange={task.onChange}
                required
                rows={3}
                value={task.review_justification || ''}
              />
            </label>
          )}
          <div className="task-form-grid">
            <label>
              <span>{t('Label')} <small>{t('Optional')}</small></span>
              <input maxLength={40} name="label" onChange={task.onChange} placeholder={t('e.g. Design')} value={task.label || ''} />
            </label>
            <label>
              <span>{t('Due date')} <small>{t('Optional')}</small></span>
              <input name="due_date" onChange={task.onChange} type="date" value={task.due_date || ''} />
            </label>
          </div>
          {allowAssignment && (
            <label>
              <span>{t('Assign to')}</span>
              <select name="assignee_id" onChange={task.onChange} value={task.assignee_id || ''}>
                <option value="">{t('Unassigned')}</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>{member.name}</option>
                ))}
              </select>
            </label>
          )}
          {autoAssignToUser && !isEditing && (
            <p className="group-modal-note">{t('New tasks you create are assigned to you. A workflow admin can reassign them later.')}</p>
          )}
          <TaskAttachments
            canManage
            disabled={saving}
            onAttachmentsChange={onAttachmentsChange}
            onPendingFilesChange={onPendingFilesChange}
            language={language}
            task={task}
          />
          <footer className="task-modal-actions">
            {isEditing && canDeleteTask && (
              <button className="dashboard-delete-button" disabled={saving} onClick={onDelete} type="button">
                <Icon name="trash" size={15} /> {t('Delete task')}
              </button>
            )}
            <div className="task-modal-actions-end">
              <button className="dashboard-secondary-button" disabled={saving} onClick={onClose} type="button">{t('Cancel')}</button>
              <button className="dashboard-primary-button" disabled={saving || (requiresReviewJustification && !task.review_justification?.trim())} type="submit">
                {saving ? t('Saving…') : isEditing ? t('Save changes') : t('Create task')}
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

function NotificationDetailModal({ notification, onClose }) {
  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section aria-labelledby="notification-detail-title" aria-modal="true" className="task-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">Review feedback</p>
            <h2 id="notification-detail-title">Task returned to To do</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <div className="task-review-justification">
          <strong>Task and justification</strong>
          <p>{notification.message}</p>
        </div>
      </section>
    </div>
  )
}

function GroupManageModal({ group, isAdmin, inviteEmail, saving, onInviteEmailChange, onInvite, onClose }) {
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
              <ProfileAvatar user={member} />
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
      </section>
    </div>
  )
}

function CollaboratorsModal({ group, isAdmin, userId, saving, onTransferAdmin, onRemoveMember, onClose }) {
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
              <ProfileAvatar user={member} />
              <span className="group-member-copy"><strong>{member.name}</strong></span>
              {member.id === group.admin_id && <span className="group-role-badge">Admin</span>}
              {isAdmin && member.id !== userId && (
                <div className="group-member-actions">
                  <button
                    className="group-member-promote-button"
                    disabled={saving}
                    onClick={() => onTransferAdmin(member)}
                    type="button"
                  >
                    Make admin
                  </button>
                  <button
                    className="dashboard-delete-button"
                    disabled={saving}
                    onClick={() => onRemoveMember(member)}
                    type="button"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function LeaveSpaceModal({ group, isAdmin, successorId, saving, onSuccessorChange, onClose, onSubmit }) {
  const otherMembers = group.members.filter((member) => member.id !== group.admin_id)
  const adminIsAlone = isAdmin && otherMembers.length === 0

  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section aria-labelledby="leave-space-title" aria-modal="true" className="task-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">{adminIsAlone ? 'Delete space' : 'Leave space'}</p>
            <h2 id="leave-space-title">{adminIsAlone ? `Delete “${group.name}” and leave?` : `Leave “${group.name}”?`}</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" disabled={saving} onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        {adminIsAlone
          ? <p className="space-delete-warning">You are the only collaborator. Leaving will permanently delete this space and its tasks.</p>
          : isAdmin
            ? (
              <>
                <p className="group-modal-note">Choose an accepted collaborator to become the new admin before you leave.</p>
                <label className="leave-admin-select">
                  <span>New admin</span>
                  <select onChange={onSuccessorChange} value={successorId}>
                    <option value="">Select a collaborator</option>
                    {otherMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                  </select>
                </label>
              </>
            )
            : <p className="group-modal-note">You will lose access to this space and its tasks. An admin can invite you again later.</p>}
        <form onSubmit={onSubmit}>
          <footer className="task-modal-actions">
            <div className="task-modal-actions-end">
              <button className="dashboard-secondary-button" disabled={saving} onClick={onClose} type="button">Cancel</button>
              <button
                className="dashboard-danger-button"
                disabled={saving || (isAdmin && !adminIsAlone && !successorId)}
                type="submit"
              >
                {saving ? 'Leaving…' : adminIsAlone ? 'Delete space and leave' : 'Leave space'}
              </button>
            </div>
          </footer>
        </form>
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

function ProfileSettingsModal({ user, saving, onClose, onSave }) {
  const [name, setName] = useState(user.name)
  const [avatarPreview, setAvatarPreview] = useState(user.avatar_url)
  const avatarPreviewUrl = useRef(null)

  useEffect(() => () => {
    if (avatarPreviewUrl.current) URL.revokeObjectURL(avatarPreviewUrl.current)
  }, [])

  const onAvatarChange = (event) => {
    if (avatarPreviewUrl.current) URL.revokeObjectURL(avatarPreviewUrl.current)
    const file = event.target.files?.[0]
    avatarPreviewUrl.current = file ? URL.createObjectURL(file) : null
    setAvatarPreview(avatarPreviewUrl.current || user.avatar_url)
  }

  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section aria-labelledby="profile-settings-title" aria-modal="true" className="task-modal profile-settings-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">Account</p>
            <h2 id="profile-settings-title">Profile settings</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" disabled={saving} onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <form className="task-modal-form" encType="multipart/form-data" onSubmit={onSave}>
          <div className="profile-settings-avatar-row">
            <ProfileAvatar
              className="profile-avatar profile-settings-avatar"
              user={{ ...user, avatar_url: avatarPreview, name }}
            />
            <span>Shown across your Taskio workspaces</span>
          </div>
          <label>
            <span>Display name</span>
            <input autoComplete="name" autoFocus maxLength={255} name="name" onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label>
            <span>Profile photo</span>
            <input accept="image/jpeg,image/png,image/webp" name="avatar" onChange={onAvatarChange} type="file" />
            <small>JPG, PNG, or WebP; up to 2 MB.</small>
          </label>
          <footer className="task-modal-actions">
            <div className="task-modal-actions-end">
              <button className="dashboard-secondary-button" disabled={saving} onClick={onClose} type="button">Cancel</button>
              <button className="dashboard-primary-button" disabled={saving || !name.trim()} type="submit">{saving ? 'Saving…' : 'Save profile'}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  )
}

function ReviewReturnModal({ task, saving, onCancel, onSubmit }) {
  const [justification, setJustification] = useState('')

  const submit = (event) => {
    event.preventDefault()
    onSubmit(event, justification.trim())
  }

  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onCancel()
    }}>
      <section aria-labelledby="review-return-title" aria-modal="true" className="task-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">Review feedback</p>
            <h2 id="review-return-title">Return “{task.title}” to To do?</h2>
          </div>
          <button aria-label="Close dialog" className="dashboard-icon-button" disabled={saving} onClick={onCancel} type="button">
            <Icon name="close" />
          </button>
        </header>
        <p className="group-modal-note">The assignee will receive this justification in their notifications, and it will be saved on the task.</p>
        <form className="task-modal-form" onSubmit={submit}>
          <label>
            <span>Justification</span>
            <textarea autoFocus maxLength={120} onChange={(event) => setJustification(event.target.value)} required rows={4} value={justification} />
          </label>
          <footer className="task-modal-actions">
            <div className="task-modal-actions-end">
              <button className="dashboard-secondary-button" disabled={saving} onClick={onCancel} type="button">Cancel</button>
              <button className="dashboard-primary-button" disabled={saving || !justification.trim()} type="submit">{saving ? 'Returning…' : 'Return to To do'}</button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  )
}

function formatTaskTimestamp(value, language = 'en') {
  if (!value) return ''

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return date.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function TaskDetailsModal({ task, workspaceName, isArchived, canEditTask, onClose, onEditTask, onAttachmentsChange, language }) {
  const t = (text) => translate(language, text)
  const status = columns.find((column) => column.id === task.status)
  const priority = priorities.find((option) => option.id === task.priority)
  const assigneeName = task.assignee?.name || t(task.group_id ? 'Unassigned' : 'You')
  const assigneeDetail = task.assignee?.email || t(task.group_id ? 'No collaborator assigned' : 'Personal task')
  const canEdit = !isArchived && canEditTask(task)

  return (
    <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section aria-labelledby="summary-task-details-title" aria-modal="true" className="task-modal task-details-modal" role="dialog">
        <header className="task-modal-header">
          <div>
            <p className="dashboard-eyebrow">{workspaceName} · {t('Task')} #{task.id}</p>
            <h2 id="summary-task-details-title">{task.title}</h2>
          </div>
          <button aria-label={t('Close task details')} className="dashboard-icon-button" onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </header>
        <div className="task-details-content">
          <section className="task-details-description">
            <h3>{t('Description')}</h3>
            <p>{task.description || t('No description has been added.')}</p>
          </section>
          <dl className="task-details-grid">
            <div>
              <dt>{t('Status')}</dt>
              <dd><span className={`task-details-status status-${status?.tone || 'slate'}`}>{t(status?.title || task.status)}</span></dd>
            </div>
            <div>
              <dt>{t('Priority')}</dt>
              <dd><span className={`task-priority priority-${task.priority}`}>{t(priority?.title || task.priority)}</span></dd>
            </div>
            <div>
              <dt>{t('Due date')}</dt>
              <dd>{formatDueDate(task.due_date, language)}</dd>
            </div>
            <div>
              <dt>{t('Label')}</dt>
              <dd>{task.label || t('No label')}</dd>
            </div>
            <div className="task-details-assignee">
              <dt>{t('Assigned collaborator')}</dt>
              <dd>
                {task.assignee
                  ? <ProfileAvatar className="task-details-avatar" user={task.assignee} />
                  : <span className="task-details-avatar">—</span>}
                <span><strong>{assigneeName}</strong><small>{assigneeDetail}</small></span>
              </dd>
            </div>
          </dl>
          {(task.created_at || task.updated_at) && (
            <div className="task-details-timestamps">
              {task.created_at && <span>{t('Created')} {formatTaskTimestamp(task.created_at, language)}</span>}
              {task.updated_at && <span>{t('Updated')} {formatTaskTimestamp(task.updated_at, language)}</span>}
            </div>
          )}
          <TaskAttachments canManage={canEdit} language={language} task={task} onAttachmentsChange={onAttachmentsChange} />
          <footer className="task-details-actions">
            <button className="dashboard-secondary-button" onClick={onClose} type="button">{t('Close')}</button>
            {canEdit && (
              <button className="dashboard-primary-button" onClick={() => onEditTask(task)} type="button">{t('Edit task')}</button>
            )}
          </footer>
        </div>
      </section>
    </div>
  )
}

function taskAttachmentsPath(task, action = '') {
  const groupQuery = task.group_id ? `?group_id=${encodeURIComponent(task.group_id)}` : ''
  const suffix = action ? `/${task.id}/attachments/${action}` : `/${task.id}/attachments`

  return `/api/tasks${suffix}${groupQuery}`
}

function taskAttachmentUrl(task, action) {
  return `${API_BASE_URL.replace(/\/$/, '')}${taskAttachmentsPath(task, action)}`
}

function formatAttachmentSize(size) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`

  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function TaskAttachments({ task, canManage, onAttachmentsChange, onPendingFilesChange, disabled = false, language }) {
  const t = (text) => translate(language, text)
  const fileInputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [removingId, setRemovingId] = useState(null)
  const [error, setError] = useState('')
  const attachments = task.attachments || []
  const pendingFiles = task.pending_files || []
  const imageMimeTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp']

  const uploadFiles = async (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return

    setError('')
    if (!task.id) {
      const tooLargeFile = files.find((file) => file.size > 20 * 1024 * 1024)
      if (tooLargeFile) {
        setError(`${tooLargeFile.name} ${t('is larger than the 20 MB file limit.')}`)
        return
      }
      onPendingFilesChange([...pendingFiles, ...files])
      return
    }

    setBusy(true)
    let nextAttachments = [...attachments]
    try {
      await ensureCsrfCookie()
      for (const file of files) {
        if (file.size > 20 * 1024 * 1024) {
          throw new Error(`${file.name} ${t('is larger than the 20 MB file limit.')}`)
        }
        const body = new FormData()
        body.append('file', file)
        const { attachment } = await apiRequest(taskAttachmentsPath(task), { method: 'POST', body })
        nextAttachments = [...nextAttachments, attachment]
        onAttachmentsChange(task.id, nextAttachments)
      }
    } catch (uploadError) {
      setError(uploadError.message || t('The file could not be uploaded.'))
    } finally {
      setBusy(false)
    }
  }

  const removePendingFile = (fileIndex) => {
    onPendingFilesChange(pendingFiles.filter((_, index) => index !== fileIndex))
  }

  const removeAttachment = async (attachmentId) => {
    setError('')
    setRemovingId(attachmentId)
    try {
      await ensureCsrfCookie()
      await apiRequest(taskAttachmentsPath(task, `${attachmentId}`), { method: 'DELETE' })
      onAttachmentsChange(task.id, attachments.filter((attachment) => attachment.id !== attachmentId))
    } catch (removeError) {
      setError(removeError.message || t('The file could not be removed.'))
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <section aria-label={t('Task documents')} className="task-attachments">
      <div className="task-attachments-heading">
        <div>
          <h3>{t('Documents')}</h3>
          <p>
            {pendingFiles.length
              ? `${pendingFiles.length} ${t('ready to upload')}${attachments.length ? ` · ${attachments.length} ${t('attached')}` : ''}`
              : attachments.length
                ? `${attachments.length} ${t(attachments.length === 1 ? 'file' : 'files')} ${t('attached')}`
                : t('Files and supporting work for this task')}
          </p>
        </div>
        {canManage && (
          <>
            <button
              className="task-attachment-add"
              disabled={disabled || busy || Boolean(removingId)}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              <Icon name="plus" size={14} />
              <span>{busy ? t('Uploading…') : t('Add files')}</span>
            </button>
            <input
              ref={fileInputRef}
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.rtf,.odt,.ods,.odp,.png,.jpg,.jpeg,.gif,.webp,.avif,.bmp,.drawio,.puml,.plantuml,.mmd,.xml"
              aria-label={t('Add task documents')}
              className="task-attachment-input"
              disabled={disabled || busy || Boolean(removingId)}
              multiple
              onChange={uploadFiles}
              type="file"
            />
          </>
        )}
      </div>
      {canManage && !task.id && <p className="task-attachments-empty">{t('Selected files will upload when you create the task.')}</p>}
      {task.id && attachments.length === 0 && pendingFiles.length === 0 && <p className="task-attachments-empty">{t('No documents have been added yet.')}</p>}
      {pendingFiles.length > 0 && (
        <ul className="task-attachment-list">
          {pendingFiles.map((file, index) => (
            <li className="task-attachment-item" key={`${file.name}-${file.lastModified}-${index}`}>
              <span aria-hidden="true" className="task-attachment-file-icon"><Icon name="file" size={17} /></span>
              <span className="task-attachment-copy">
                <strong title={file.name}>{file.name}</strong>
                <small>{formatAttachmentSize(file.size)} · {t('Ready to upload')}</small>
              </span>
              {canManage && (
                <button
                  aria-label={`${t('Remove')} ${file.name}`}
                  className="task-attachment-remove"
                  disabled={disabled || busy || Boolean(removingId)}
                  onClick={() => removePendingFile(index)}
                  type="button"
                >
                  <Icon name="trash" size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {attachments.length > 0 && (
        <ul className="task-attachment-list">
          {attachments.map((attachment) => {
            const previewUrl = taskAttachmentUrl(task, `${attachment.id}/preview`)
            const downloadUrl = taskAttachmentUrl(task, `${attachment.id}/download`)
            const isImage = imageMimeTypes.includes(attachment.mime_type)

            return (
              <li className="task-attachment-item" key={attachment.id}>
                {isImage
                  ? <a aria-label={`${t('Preview')} ${attachment.original_name}`} className="task-attachment-preview" href={previewUrl} rel="noreferrer" target="_blank"><img alt="" loading="lazy" src={previewUrl} /></a>
                  : <span aria-hidden="true" className="task-attachment-file-icon"><Icon name="file" size={17} /></span>}
                <span className="task-attachment-copy">
                  <a href={downloadUrl} title={`${t('Download')} ${attachment.original_name}`}>{attachment.original_name}</a>
                  <small>{[
                    formatAttachmentSize(attachment.size),
                    attachment.uploader?.name,
                    attachment.created_at ? formatTaskTimestamp(attachment.created_at, language) : null,
                  ].filter(Boolean).join(' · ')}</small>
                </span>
                <a aria-label={`${t('Download')} ${attachment.original_name}`} className="task-attachment-download" href={downloadUrl}><Icon name="download" size={15} /></a>
                {canManage && (
                  <button aria-label={`${t('Remove')} ${attachment.original_name}`} className="task-attachment-remove" disabled={busy || removingId === attachment.id} onClick={() => removeAttachment(attachment.id)} type="button">
                    <Icon name="trash" size={14} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {canManage && <p className="task-attachments-hint">{t('PDFs, office documents, UML source files, and images up to 20 MB each.')}</p>}
      {error && <p className="task-attachments-error" role="alert">{error}</p>}
    </section>
  )
}

function SummaryTaskList({ tasks, emptyMessage, onSelectTask, todayKey, language }) {
  const t = (text) => translate(language, text)
  if (tasks.length === 0) return <p className="summary-empty-state">{t(emptyMessage)}</p>

  return (
    <div className="summary-task-list">
      {tasks.slice(0, 5).map((task) => (
        <button
          aria-label={`${t('View details for')} ${task.title}`}
          className="summary-task-row"
          key={task.id}
          onClick={() => onSelectTask(task)}
          type="button"
        >
          <span className="summary-task-copy">
            <strong>{task.title}</strong>
            <small>{task.assignee?.name || t(task.group_id ? 'Unassigned' : 'You')}</small>
          </span>
            <span className={`summary-task-date${task.due_date < todayKey ? ' is-overdue' : ''}`}>{formatDueDate(task.due_date, language)}</span>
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
  nextWeekKey,
  canEditTask,
  onEditTask,
  onAttachmentsChange,
  language,
}) {
  const t = (text) => translate(language, text)
  const maxPriorityCount = Math.max(1, ...prioritySummary.map((priority) => priority.count))
  const maxAssigneeCount = Math.max(1, ...assigneeSummary.map((assignee) => assignee.count))
  const [taskFilters, setTaskFilters] = useState({ status: 'all', priority: 'all', due: 'all', assigneeId: null })
  const [selectedTask, setSelectedTask] = useState(null)
  const summaryExplorerRef = useRef(null)
  const selectedAssigneeId = taskFilters.assigneeId
  const selectedAssignee = assigneeSummary.find((assignee) => assignee.id === selectedAssigneeId) || null
  const selectedAssigneeTasks = selectedAssignee
    ? tasks.filter((task) => selectedAssignee.taskIds.includes(task.id))
      .sort((first, second) => columns.findIndex((column) => column.id === first.status) - columns.findIndex((column) => column.id === second.status))
    : []
  const allPriorityCounts = priorities.map((priority) => ({
    ...priority,
    count: tasks.filter((task) => task.priority === priority.id).length,
  }))
  const filteredSummaryTasks = tasks
    .filter((task) => {
      const matchesStatus = taskFilters.status === 'all'
        || (taskFilters.status === 'open' ? task.status !== 'done' : task.status === taskFilters.status)
      const matchesPriority = taskFilters.priority === 'all' || task.priority === taskFilters.priority
      const matchesDue = taskFilters.due === 'all'
        || (taskFilters.due === 'overdue' && task.status !== 'done' && task.due_date && task.due_date < todayKey)
        || (taskFilters.due === 'soon' && task.status !== 'done' && task.due_date && task.due_date >= todayKey && task.due_date <= nextWeekKey)
        || (taskFilters.due === 'none' && task.status !== 'done' && !task.due_date)
      const matchesAssignee = !selectedAssignee || selectedAssignee.taskIds.includes(task.id)

      return matchesStatus && matchesPriority && matchesDue && matchesAssignee
    })
    .sort((first, second) => (first.due_date || '9999-12-31').localeCompare(second.due_date || '9999-12-31')
      || first.position - second.position || first.id - second.id)

  const scrollToTaskExplorer = () => window.setTimeout(() => (
    summaryExplorerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  ), 0)
  const resetTaskFilters = (shouldScroll = true) => {
    setTaskFilters({ status: 'all', priority: 'all', due: 'all', assigneeId: null })
    if (shouldScroll) scrollToTaskExplorer()
  }
  const applyTaskFilterPreset = (filters) => {
    setTaskFilters({ status: 'all', priority: 'all', due: 'all', assigneeId: null, ...filters })
    scrollToTaskExplorer()
  }
  const toggleAssigneeFilter = (assigneeId, shouldScroll = false) => {
    setTaskFilters((current) => ({
      ...current,
      assigneeId: current.assigneeId === assigneeId ? null : assigneeId,
    }))
    if (shouldScroll) scrollToTaskExplorer()
  }
  const filtersAreActive = taskFilters.status !== 'all'
    || taskFilters.priority !== 'all'
    || taskFilters.due !== 'all'
    || Boolean(taskFilters.assigneeId)

  return (
    <section aria-label={t(`${workspaceKind} data`)} className="workspace-summary-page">
      <div className="workspace-summary-metrics">
        <button aria-pressed={!filtersAreActive} className={`workspace-summary-metric${!filtersAreActive ? ' is-selected' : ''}`} onClick={resetTaskFilters} type="button">
          <span className="summary-metric-icon metric-icon-blue"><Icon name="board" size={17} /></span>
          <span className="summary-metric-copy"><small>{t('Total tasks')}</small><strong>{tasks.length}</strong><span>{t('Across every status')}</span></span>
        </button>
        <button aria-pressed={taskFilters.status === 'done'} className={`workspace-summary-metric${taskFilters.status === 'done' ? ' is-selected' : ''}`} onClick={() => applyTaskFilterPreset({ status: 'done' })} type="button">
          <span className="summary-metric-icon metric-icon-green"><Icon name="check" size={17} /></span>
          <span className="summary-metric-copy"><small>{t('Completed')}</small><strong>{doneCount}</strong><span>{completionRate}% {t('of all tasks')}</span></span>
        </button>
        <button aria-pressed={taskFilters.status === 'in_progress'} className={`workspace-summary-metric${taskFilters.status === 'in_progress' ? ' is-selected' : ''}`} onClick={() => applyTaskFilterPreset({ status: 'in_progress' })} type="button">
          <span className="summary-metric-icon metric-icon-violet"><Icon name="clock" size={17} /></span>
          <span className="summary-metric-copy"><small>{t('In progress')}</small><strong>{inProgressCount}</strong><span>{openTaskCount} {t('open tasks')}</span></span>
        </button>
        <button aria-pressed={taskFilters.due === 'overdue'} className={`workspace-summary-metric${taskFilters.due === 'overdue' ? ' is-selected' : ''}`} onClick={() => applyTaskFilterPreset({ due: 'overdue' })} type="button">
          <span className="summary-metric-icon metric-icon-rose"><Icon name="alert" size={17} /></span>
          <span className="summary-metric-copy"><small>{t('Overdue')}</small><strong>{overdueTasks.length}</strong><span>{t('Open tasks past due')}</span></span>
        </button>
        <button aria-pressed={taskFilters.due === 'soon'} className={`workspace-summary-metric${taskFilters.due === 'soon' ? ' is-selected' : ''}`} onClick={() => applyTaskFilterPreset({ due: 'soon' })} type="button">
          <span className="summary-metric-icon metric-icon-amber"><Icon name="calendar" size={17} /></span>
          <span className="summary-metric-copy"><small>{t('Due in 7 days')}</small><strong>{dueSoonTasks.length}</strong><span>{t('Upcoming open tasks')}</span></span>
        </button>
        <button aria-pressed={taskFilters.due === 'none'} className={`workspace-summary-metric${taskFilters.due === 'none' ? ' is-selected' : ''}`} onClick={() => applyTaskFilterPreset({ due: 'none' })} type="button">
          <span className="summary-metric-icon metric-icon-slate"><Icon name="calendar" size={17} /></span>
          <span className="summary-metric-copy"><small>{t('No due date')}</small><strong>{noDueDateCount}</strong><span>{t('Open tasks with no deadline')}</span></span>
        </button>
      </div>

      <div className="workspace-summary-panels">
        <section aria-labelledby="summary-status-title" className="workspace-summary-panel">
          <header className="workspace-summary-panel-heading">
            <div><h2 id="summary-status-title">{t('Task status')}</h2><p>{tasks.length} {t('tasks in')} {workspaceName}</p></div>
            <span className="summary-panel-total">{tasks.length}</span>
          </header>
          <div className="summary-status-content">
            <div
              aria-label={`${tasks.length} ${t('total tasks')}. ${taskStatusSummary.map((status) => `${t(status.title)} ${status.count}`).join(', ')}`}
              className="task-status-donut summary-status-donut"
              role="img"
              style={{ '--task-status-gradient': taskStatusGradient }}
            >
              <span>{tasks.length}</span>
            </div>
            <div className="task-status-summary-legend">
              {taskStatusSummary.map((status) => (
                <button
                  aria-pressed={taskFilters.status === status.id}
                  className={`task-status-legend-item summary-status-filter${taskFilters.status === status.id ? ' is-selected' : ''}`}
                  key={status.id}
                  onClick={() => applyTaskFilterPreset({ status: status.id })}
                  type="button"
                >
                  <i style={{ background: taskStatusColors[status.id] }} />
                  <span>{t(status.title)}</span>
                  <strong>{status.count}</strong>
                </button>
              ))}
            </div>
          </div>
          <div className="summary-completion-track" aria-label={`${completionRate}% ${t('complete')}`}>
            <span style={{ width: `${completionRate}%` }} />
          </div>
        </section>

        <section aria-labelledby="summary-priority-title" className="workspace-summary-panel">
          <header className="workspace-summary-panel-heading">
            <div><h2 id="summary-priority-title">{t('Open tasks by priority')}</h2><p>{openTaskCount} {t('unfinished tasks')}</p></div>
          </header>
          <div className="summary-priority-list">
            {prioritySummary.map((priority) => (
              <button
                aria-pressed={taskFilters.priority === priority.id && taskFilters.status === 'open'}
                className={`summary-priority-row summary-priority-filter${taskFilters.priority === priority.id && taskFilters.status === 'open' ? ' is-selected' : ''}`}
                key={priority.id}
                onClick={() => applyTaskFilterPreset({ status: 'open', priority: priority.id })}
                type="button"
              >
                <span className={`summary-priority-dot priority-dot-${priority.id}`} />
                <span>{t(priority.title)}</span>
                <div className="summary-priority-track"><i style={{ width: `${(priority.count / maxPriorityCount) * 100}%` }} /></div>
                <strong>{priority.count}</strong>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="summary-deadlines-title" className="workspace-summary-panel">
          <header className="workspace-summary-panel-heading">
            <div><h2 id="summary-deadlines-title">{t('Deadlines')}</h2><p>{noDueDateCount} {t(noDueDateCount === 1 ? 'open task has no due date' : 'open tasks have no due date')}</p></div>
          </header>
          <div className="summary-deadline-columns">
            <div>
              <h3 className="summary-subheading">{t('Overdue')} <strong>{overdueTasks.length}</strong></h3>
              <SummaryTaskList
                emptyMessage="No overdue tasks."
                onSelectTask={setSelectedTask}
                tasks={overdueTasks}
                todayKey={todayKey}
                language={language}
              />
            </div>
            <div>
              <h3 className="summary-subheading">{t('Due in the next 7 days')} <strong>{dueSoonTasks.length}</strong></h3>
              <SummaryTaskList
                emptyMessage="Nothing due in the next 7 days."
                onSelectTask={setSelectedTask}
                tasks={dueSoonTasks}
                todayKey={todayKey}
                language={language}
              />
            </div>
          </div>
        </section>

        <section aria-labelledby="summary-workload-title" className="workspace-summary-panel">
          <header className="workspace-summary-panel-heading">
            <div><h2 id="summary-workload-title">{t('Task workload')}</h2><p>{t(workspaceKind === 'Personal workspace' ? 'Tasks in your workspace' : 'Tasks by assignee')}</p></div>
          </header>
          {assigneeSummary.length > 0
            ? (
              <div className="summary-workload-list">
                {assigneeSummary.map((assignee) => (
                  <button
                    aria-label={`${t('Show tasks for')} ${assignee.name}`}
                    aria-pressed={selectedAssigneeId === assignee.id}
                    className={`summary-workload-row${selectedAssigneeId === assignee.id ? ' is-selected' : ''}`}
                    key={assignee.id}
                    onClick={() => toggleAssigneeFilter(assignee.id, true)}
                    type="button"
                  >
                    <ProfileAvatar className="summary-workload-avatar" user={assignee} />
                    <span className="summary-workload-name">{assignee.name}</span>
                    <span className="summary-workload-track"><i style={{ width: `${(assignee.count / maxAssigneeCount) * 100}%` }} /></span>
                    <strong>{assignee.count}</strong>
                  </button>
                ))}
              </div>
            )
            : <p className="summary-empty-state">{t('No tasks to report yet.')}</p>}
          {selectedAssignee && (
            <div aria-label={`${t('Tasks for')} ${selectedAssignee.name}`} className="summary-assignee-tasks" role="region">
              <div className="summary-assignee-tasks-heading">
                <strong>{t('Tasks for')} {selectedAssignee.name}</strong>
                <span>{selectedAssigneeTasks.length}</span>
              </div>
              {selectedAssigneeTasks.length > 0
                ? (
                  <div className="summary-assignee-task-list">
                    {selectedAssigneeTasks.map((task) => (
                      <button aria-label={`${t('View details for')} ${task.title}`} className="summary-assignee-task-row" key={task.id} onClick={() => setSelectedTask(task)} type="button">
                        <span className="summary-assignee-task-title">{task.title}</span>
                        <span className="summary-assignee-task-status">
                          <i style={{ background: taskStatusColors[task.status] }} />
                          {t(columns.find((column) => column.id === task.status)?.title || task.status)}
                        </span>
                      </button>
                    ))}
                  </div>
                )
                : <p className="summary-empty-state">{t('No tasks assigned to this user.')}</p>}
            </div>
          )}
          {reviewCount > 0 && <p className="summary-review-note">{reviewCount} {t(reviewCount === 1 ? 'task is waiting for review.' : 'tasks are waiting for review.')}</p>}
        </section>
      </div>
      <section aria-labelledby="summary-task-explorer-title" className="summary-task-explorer" ref={summaryExplorerRef}>
        <header className="summary-task-explorer-heading">
          <div>
            <p className="dashboard-eyebrow">{t('Explore workspace tasks')}</p>
            <h2 id="summary-task-explorer-title">{t('Task directory')}</h2>
            <p>{t('Open any task to see its full description, dates, priority, status, and assignee.')}</p>
          </div>
          <span className="summary-directory-count">{filteredSummaryTasks.length} {t('of')} {tasks.length}</span>
        </header>
        <div className="summary-task-filters">
          <div aria-label={t('Filter tasks by status')} className="summary-filter-group">
            <span>{t('Status')}</span>
            <button aria-pressed={taskFilters.status === 'all'} className={taskFilters.status === 'all' ? 'is-selected' : ''} onClick={() => setTaskFilters((current) => ({ ...current, status: 'all' }))} type="button">{t('All')}</button>
            <button aria-pressed={taskFilters.status === 'open'} className={taskFilters.status === 'open' ? 'is-selected' : ''} onClick={() => setTaskFilters((current) => ({ ...current, status: 'open' }))} type="button">{t('Open')}<small>{openTaskCount}</small></button>
            {taskStatusSummary.map((status) => (
              <button aria-pressed={taskFilters.status === status.id} className={taskFilters.status === status.id ? 'is-selected' : ''} key={status.id} onClick={() => setTaskFilters((current) => ({ ...current, status: status.id }))} type="button">
                {t(status.title)}<small>{status.count}</small>
              </button>
            ))}
          </div>
          <div aria-label={t('Filter tasks by priority')} className="summary-filter-group">
            <span>{t('Priority')}</span>
            <button aria-pressed={taskFilters.priority === 'all'} className={taskFilters.priority === 'all' ? 'is-selected' : ''} onClick={() => setTaskFilters((current) => ({ ...current, priority: 'all' }))} type="button">{t('All')}</button>
            {allPriorityCounts.map((priority) => (
              <button aria-pressed={taskFilters.priority === priority.id} className={taskFilters.priority === priority.id ? 'is-selected' : ''} key={priority.id} onClick={() => setTaskFilters((current) => ({ ...current, priority: priority.id }))} type="button">
                {t(priority.title)}<small>{priority.count}</small>
              </button>
            ))}
          </div>
          <div aria-label={t('Filter tasks by due date')} className="summary-filter-group">
            <span>{t('Due date')}</span>
            {[
              { id: 'all', title: 'Any date', count: tasks.length },
              { id: 'overdue', title: 'Overdue', count: overdueTasks.length },
              { id: 'soon', title: 'Next 7 days', count: dueSoonTasks.length },
              { id: 'none', title: 'No date', count: noDueDateCount },
            ].map((dueFilter) => (
              <button aria-pressed={taskFilters.due === dueFilter.id} className={taskFilters.due === dueFilter.id ? 'is-selected' : ''} key={dueFilter.id} onClick={() => setTaskFilters((current) => ({ ...current, due: dueFilter.id }))} type="button">
                {t(dueFilter.title)}<small>{dueFilter.count}</small>
              </button>
            ))}
          </div>
          {selectedAssignee && (
            <div aria-label={t('Filtered by collaborator')} className="summary-active-assignee-filter">
              <span>{t('Collaborator')}: <strong>{selectedAssignee.name}</strong></span>
              <button onClick={() => toggleAssigneeFilter(selectedAssignee.id)} type="button">{t('Clear')}</button>
            </div>
          )}
          {filtersAreActive && <button className="summary-clear-filters" onClick={() => resetTaskFilters(false)} type="button">{t('Clear all filters')}</button>}
        </div>
        <div aria-live="polite" className="summary-directory-results">
          {filteredSummaryTasks.length > 0
            ? filteredSummaryTasks.map((task) => {
              const taskStatus = columns.find((column) => column.id === task.status)
              const assigneeName = task.assignee?.name || t(task.group_id ? 'Unassigned' : 'You')
              const isOverdue = task.status !== 'done' && task.due_date && task.due_date < todayKey

              return (
                <button aria-label={`${t('View details for')} ${task.title}`} className="summary-directory-row" key={task.id} onClick={() => setSelectedTask(task)} type="button">
                  <span className="summary-directory-copy">
                    <strong>{task.title}</strong>
                    <small>{task.description || t('No description added.')}</small>
                  </span>
                  <span className={`summary-directory-status status-${taskStatus?.tone || 'slate'}`}>{t(taskStatus?.title || task.status)}</span>
                  <span className={`task-priority priority-${task.priority}`}>{t(priorities.find((priority) => priority.id === task.priority)?.title || task.priority)}</span>
                  <span className={`summary-directory-due${isOverdue ? ' is-overdue' : ''}`}><Icon name="calendar" size={13} />{formatDueDate(task.due_date, language)}</span>
                  <span className="summary-directory-assignee" title={assigneeName}>
                    {task.assignee
                      ? <ProfileAvatar className="summary-directory-assignee-avatar" user={task.assignee} />
                      : <i>—</i>}
                    {assigneeName}
                  </span>
                  <Icon name="chevronDown" size={15} />
                </button>
              )
            })
            : <p className="summary-directory-empty">{t(filtersAreActive ? 'No tasks match these filters. Try clearing one or more filters.' : 'No tasks in this workspace yet. Create a task from the board to start building this summary.')}</p>}
        </div>
      </section>
      {selectedTask && (
        <TaskDetailsModal
          canEditTask={canEditTask}
          isArchived={isArchived}
          onAttachmentsChange={(taskId, attachments) => {
            setSelectedTask((current) => current?.id === taskId ? { ...current, attachments } : current)
            onAttachmentsChange(taskId, attachments)
          }}
          onClose={() => setSelectedTask(null)}
          onEditTask={(task) => {
            setSelectedTask(null)
            onEditTask(task)
          }}
          task={selectedTask}
          language={language}
          workspaceName={workspaceName}
        />
      )}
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
  onLeave,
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
          {isGroup && (
            <button className="space-menu-item space-menu-item-danger" onClick={() => {
              onLeave()
              onClose()
            }} role="menuitem" type="button">
              <span className="space-menu-symbol" aria-hidden="true">↗</span>
              Leave space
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

function DashboardPage({ initialView = 'board', routeWorkspace = '', onNavigate, language, onLanguageChange }) {
  const t = (text) => translate(language, text)
  const [view, setView] = useState(initialView)
  const [scheduleWeek, setScheduleWeek] = useState(() => startOfWeek(new Date()))
  const [user, setUser] = useState(null)
  const [tasks, setTasks] = useState([])
  const [groups, setGroups] = useState([])
  const [personalWorkspace, setPersonalWorkspace] = useState(null)
  const [invitations, setInvitations] = useState([])
  const [notifications, setNotifications] = useState([])
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0)
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false)
  const [selectedNotification, setSelectedNotification] = useState(null)
  const [selectedGroupId, setSelectedGroupId] = useState(null)
  const [boardLoading, setBoardLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [draggingTaskId, setDraggingTaskId] = useState(null)
  const [pendingReviewReturn, setPendingReviewReturn] = useState(null)
  const [toast, setToast] = useState(null)
  const [showAddCollaborator, setShowAddCollaborator] = useState(false)
  const [showCollaborators, setShowCollaborators] = useState(false)
  const [showCreateWorkflow, setShowCreateWorkflow] = useState(false)
  const [showGroupSettings, setShowGroupSettings] = useState(false)
  const [showSpaceSettings, setShowSpaceSettings] = useState(false)
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false)
  const [showProfileSettings, setShowProfileSettings] = useState(false)
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false)
  const [backgroundMenuOpen, setBackgroundMenuOpen] = useState(false)
  const [deleteConfirmation, setDeleteConfirmation] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [leaveSuccessorId, setLeaveSuccessorId] = useState('')
  const [groupSaving, setGroupSaving] = useState(false)
  const [spaceSaving, setSpaceSaving] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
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
        const [notificationData, invitationData, groupData, taskData] = await Promise.all([
          apiRequest('/api/notifications'),
          apiRequest('/api/invitations'),
          apiRequest('/api/groups'),
          selectedGroupId || personalWorkspace
            ? apiRequest(`/api/tasks${taskContextQuery}`)
            : Promise.resolve({ tasks: [] }),
        ])
        if (active) {
          setNotifications(notificationData.notifications)
          setUnreadNotificationCount(notificationData.unread_count)
          setInvitations(invitationData.invitations)
          setGroups(groupData.groups)
          if (selectedGroupId || personalWorkspace) setTasks(taskData.tasks)
        }
      } catch {
        // Keep the last known dashboard data if a background refresh fails.
      }
    }

    refreshNotifications()
    const intervalId = window.setInterval(refreshNotifications, 20000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [loading, personalWorkspace, selectedGroupId, taskContextQuery, user])

  const notify = useCallback((message, type = 'error') => {
    setToast(message ? { message, type } : null)
  }, [])

  const markNotificationsAsSeen = useCallback(async () => {
    const unreadIds = notifications.filter((notification) => !notification.is_read).map((notification) => notification.id)
    setNotificationPanelOpen(false)
    if (unreadIds.length === 0) return

    setNotifications((current) => current.map((notification) => (
      unreadIds.includes(notification.id) ? { ...notification, is_read: true } : notification
    )))
    setUnreadNotificationCount(0)

    try {
      await ensureCsrfCookie()
      await Promise.all(unreadIds.map((notificationId) => (
        apiRequest(`/api/notifications/${notificationId}/read`, { method: 'PATCH' })
      )))
      const { notifications: latestNotifications, unread_count: unreadCount } = await apiRequest('/api/notifications')
      setNotifications(latestNotifications)
      setUnreadNotificationCount(unreadCount)
    } catch (error) {
      try {
        const { notifications: latestNotifications, unread_count: unreadCount } = await apiRequest('/api/notifications')
        setNotifications(latestNotifications)
        setUnreadNotificationCount(unreadCount)
      } catch {
        // Keep the optimistic read state if the notification service is unavailable.
      }
      notify(error.message)
    }
  }, [notifications, notify])

  useEffect(() => {
    if (!notificationPanelOpen) return undefined

    const closeNotifications = (event) => {
      const isEscape = event.type === 'keydown' && event.key === 'Escape'
      const clickedOutside = event.type === 'pointerdown' && !notificationsRef.current?.contains(event.target)
      if (isEscape || clickedOutside) markNotificationsAsSeen()
    }
    document.addEventListener('pointerdown', closeNotifications)
    document.addEventListener('keydown', closeNotifications)
    return () => {
      document.removeEventListener('pointerdown', closeNotifications)
      document.removeEventListener('keydown', closeNotifications)
    }
  }, [markNotificationsAsSeen, notificationPanelOpen])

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

  const selectNotification = (notification) => {
    markNotificationsAsSeen()
    if (notification.type === 'invitation') {
      window.setTimeout(() => document.getElementById('group-invitations')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
      return
    }
    if (notification.type === 'task_returned_to_todo') {
      setSelectedNotification(notification)
      if (notification.group_id) switchWorkspace(notification.group_id)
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
    const path = nextView === 'summary' ? '/dashboard/summary' : nextView === 'schedule' ? '/dashboard/schedule' : '/dashboard'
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

  const leaveSpace = async (event) => {
    event.preventDefault()
    if (!selectedGroup) return

    setSpaceSaving(true)
    try {
      await ensureCsrfCookie()
      await apiRequest(`/api/groups/${selectedGroup.id}/leave`, {
        method: 'DELETE',
        ...(isGroupAdmin ? { body: JSON.stringify({ user_id: leaveSuccessorId ? Number(leaveSuccessorId) : null }) } : {}),
      })
      const remainingGroups = groups.filter((group) => group.id !== selectedGroup.id)
      const nextGroup = remainingGroups.find((group) => !group.is_archived) || remainingGroups[0] || null
      setGroups(remainingGroups)
      setSelectedGroupId(nextGroup?.id || null)
      setTasks([])
      setBoardLoading(Boolean(nextGroup || personalWorkspace))
      setShowLeaveConfirm(false)
      setLeaveSuccessorId('')
      setLoadError('')
      closeSpaceMenu()
      onNavigate(dashboardUrl('board', nextGroup?.id || null), true)
      notify(
        isGroupAdmin && selectedGroup.members.length === 1
          ? 'The space was deleted because you were its only collaborator.'
          : `You left ${selectedGroup.name}.`,
        'success',
      )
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

  const transferGroupAdmin = async (member) => {
    if (!selectedGroup || !isGroupAdmin || !window.confirm(`Make ${member.name} the admin of ${selectedGroup.name}? You will become a regular member.`)) return

    setGroupSaving(true)

    try {
      await ensureCsrfCookie()
      const { group } = await apiRequest(`/api/groups/${selectedGroup.id}/admin`, {
        method: 'PUT',
        body: JSON.stringify({ user_id: member.id }),
      })
      setGroups((current) => current.map((item) => (item.id === group.id ? group : item)))
      setShowCollaborators(false)
      notify(`${member.name} is now the group admin.`, 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setGroupSaving(false)
    }
  }

  const removeCollaborator = async (member) => {
    if (!selectedGroup || !isGroupAdmin || !window.confirm(`Remove ${member.name} from ${selectedGroup.name}? They will lose access to this space.`)) return

    setGroupSaving(true)
    try {
      await ensureCsrfCookie()
      const { group } = await apiRequest(`/api/groups/${selectedGroup.id}/members/${member.id}`, { method: 'DELETE' })
      setGroups((current) => current.map((item) => (item.id === group.id ? group : item)))
      notify(`${member.name} was removed from the space.`, 'success')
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
    const assignedUser = task.assignee || (!selectedGroup ? user : null)
    const name = assignedUser?.name || (selectedGroup ? 'Unassigned' : 'You')
    const key = task.assignee?.id ? `user-${task.assignee.id}` : name
    const current = summary.get(key) || { id: key, name, avatar_url: assignedUser?.avatar_url, count: 0, taskIds: [] }
    current.count += 1
    current.taskIds.push(task.id)
    summary.set(key, current)
    return summary
  }, new Map()).values()].sort((first, second) => second.count - first.count || first.name.localeCompare(second.name))
  const workspaceName = selectedGroup?.name || personalWorkspaceName
  const workspaceKind = selectedGroup ? 'Group workspace' : 'Personal workspace'
  const scheduleDays = getWeekDays(scheduleWeek, language)
  const canEditTask = (task) => !selectedGroupId
    || isGroupAdmin
    || Number(task.assignee_id) === Number(user?.id)
  const canMarkDone = !selectedGroupId || isGroupAdmin

  const openTaskForm = (task = null, status = 'todo', dueDate = '') => {
    if (task && (isArchived || !canEditTask(task))) return

    setDraft(task
      ? {
          ...task,
          due_date: task.due_date || '',
          assignee_id: task.assignee_id || '',
          initial_status: task.status,
          initial_review_justification: task.review_justification,
          review_justification: '',
        }
      : { ...emptyDraft, status, due_date: dueDate })
  }

  const updateDraft = (event) => {
    const { name, value } = event.target
    setDraft((current) => ({ ...current, [name]: value }))
  }

  const updateTaskAttachments = (taskId, attachments) => {
    setTasks((current) => current.map((task) => task.id === taskId ? { ...task, attachments } : task))
    setDraft((current) => current?.id === taskId ? { ...current, attachments } : current)
  }

  const updatePendingTaskFiles = (files) => {
    setDraft((current) => ({ ...current, pending_files: files }))
  }

  const saveTask = async (event) => {
    event.preventDefault()
    if (!draft) return

    setSaving(true)
    let savedTask = null
    let pendingFiles = [...(draft.pending_files || [])]
    const hasPendingFiles = pendingFiles.length > 0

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
        ...(selectedGroupId && isGroupAdmin && draft.initial_status === 'review' && draft.status === 'todo'
          ? { review_justification: draft.review_justification.trim() }
          : {}),
      }
      const response = await apiRequest(
        draft.id ? `/api/tasks/${draft.id}${taskContextQuery}` : '/api/tasks',
        {
          method: draft.id ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      )
      savedTask = response.task
      setDraft((current) => current ? { ...current, ...savedTask, pending_files: pendingFiles } : current)

      for (const file of [...pendingFiles]) {
        if (file.size > 20 * 1024 * 1024) {
          throw new Error(`${file.name} is larger than the 20 MB file limit.`)
        }
        const body = new FormData()
        body.append('file', file)
        const { attachment } = await apiRequest(taskAttachmentsPath(savedTask), { method: 'POST', body })
        savedTask = {
          ...savedTask,
          attachments: [...(savedTask.attachments || []), attachment],
        }
        pendingFiles = pendingFiles.slice(1)
        setDraft((current) => current ? { ...current, ...savedTask, pending_files: pendingFiles } : current)
      }

      setTasks((current) => {
        const updated = draft.id
          ? current.map((task) => (task.id === savedTask.id ? savedTask : task))
          : [...current, savedTask]

        return updated.sort((first, second) => first.position - second.position || first.id - second.id)
      })
      setDraft(null)
      notify(
        draft.id
          ? hasPendingFiles ? 'Task updated and files attached.' : 'Task updated.'
          : hasPendingFiles ? 'Task created and files attached.' : 'Task created.',
        'success',
      )
    } catch (error) {
      if (savedTask) {
        setTasks((current) => {
          const updated = current.some((task) => task.id === savedTask.id)
            ? current.map((task) => (task.id === savedTask.id ? savedTask : task))
            : [...current, savedTask]
          return updated.sort((first, second) => first.position - second.position || first.id - second.id)
        })
        setDraft((current) => current ? { ...current, ...savedTask, pending_files: pendingFiles } : current)
        const action = draft.id ? 'Task saved' : 'Task created'
        notify(`${action}, but a file could not be uploaded: ${error.message} Select Save to retry the remaining files.`)
      } else {
        notify(error.message)
      }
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

    if (selectedGroupId && isGroupAdmin && task.status === 'review' && status === 'todo') {
      setPendingReviewReturn({ task, position })
      setDraggingTaskId(null)
      return
    }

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

  const submitReviewReturn = async (event, justification) => {
    event.preventDefault()
    if (!pendingReviewReturn || !justification) return

    setSaving(true)
    try {
      await ensureCsrfCookie()
      const { task: updatedTask } = await apiRequest(
        `/api/tasks/${pendingReviewReturn.task.id}${taskContextQuery}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'todo',
            position: pendingReviewReturn.position,
            review_justification: justification,
          }),
        },
      )
      setTasks((current) => current.map((task) => (task.id === updatedTask.id ? updatedTask : task)))
      setPendingReviewReturn(null)
      notify('Task returned to To do. The assignee has been notified.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setSaving(false)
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

  const updateProfile = async (event) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    formData.set('name', String(formData.get('name') || '').trim())
    setProfileSaving(true)

    try {
      await ensureCsrfCookie()
      const { user: updatedUser } = await apiRequest('/api/profile', {
        method: 'POST',
        body: formData,
      })
      setUser(updatedUser)
      setGroups((current) => current.map((group) => ({
        ...group,
        admin_name: group.admin_id === updatedUser.id ? updatedUser.name : group.admin_name,
        members: group.members.map((member) => (
          member.id === updatedUser.id
            ? { ...member, name: updatedUser.name, avatar_url: updatedUser.avatar_url }
            : member
        )),
      })))
      setTasks((current) => current.map((task) => (
        task.assignee?.id === updatedUser.id
          ? {
              ...task,
              assignee: {
                ...task.assignee,
                name: updatedUser.name,
                avatar_url: updatedUser.avatar_url,
              },
            }
          : task
      )))
      setShowProfileSettings(false)
      notify('Profile updated.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setProfileSaving(false)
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
      onLeave={() => {
        setLeaveSuccessorId('')
        setShowLeaveConfirm(true)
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
        <button className="dashboard-primary-button" onClick={() => window.location.reload()} type="button">{t('Try again')}</button>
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
          <a aria-label="Taskio dashboard" className="dashboard-brand" href="/dashboard"><img alt="Taskio" src={taskioLogo} /></a>
          <div className="workspace-empty-profile">
            <LanguageToggle language={language} onChange={onLanguageChange} />
            <span>{user.name}</span>
            <button aria-label={t('Sign out')} className="dashboard-icon-button" onClick={logout} type="button"><Icon name="signOut" size={17} /></button>
          </div>
        </header>
        <section className="workspace-empty-card">
          <div aria-hidden="true" className="workspace-empty-icon"><Icon name="plus" size={24} /></div>
          <p className="dashboard-eyebrow">{t('Workspace setup')}</p>
          <h1>{t('No workflows yet')}</h1>
          <p>{t('Create a workflow to start organizing your tasks.')}</p>
          <form onSubmit={createWorkflow}>
            <label htmlFor="new-workspace-name">{t('Workflow name')}</label>
            <input
              autoFocus
              id="new-workspace-name"
              maxLength={80}
              onChange={(event) => setNewWorkspaceName(event.target.value)}
              placeholder={t('For example, Product launch')}
              required
              value={newWorkspaceName}
            />
            {workspaceCreateError && <p className="workspace-create-error" role="alert">{workspaceCreateError}</p>}
            <button className="dashboard-primary-button" disabled={workspaceCreating || !newWorkspaceName.trim()} type="submit">
              <Icon name="plus" size={16} /> {workspaceCreating ? t('Creating…') : t('Create workflow')}
            </button>
          </form>
        </section>
        <button
          aria-label={t('Edit profile')}
          className="dashboard-profile-trigger workspace-empty-profile-trigger"
          onClick={() => setShowProfileSettings(true)}
          type="button"
        >
          <ProfileAvatar user={user} />
        </button>
        {showProfileSettings && (
          <ProfileSettingsModal
            onClose={() => setShowProfileSettings(false)}
            onSave={updateProfile}
            saving={profileSaving}
            user={user}
          />
        )}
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
        <a aria-label="Taskio dashboard" className="dashboard-brand" href="/dashboard">
          <img alt="Taskio" src={taskioLogo} />
        </a>
        <div className="workspace-switcher">
          <span className="workspace-avatar">T</span>
          <select
            aria-label={t('Select workspace')}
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
          <span className="dashboard-nav-label">{t('Workspace')}</span>
          <a
            aria-current={view === 'board' ? 'page' : undefined}
            className={`dashboard-nav-item${view === 'board' ? ' is-active' : ''}`}
            href={dashboardUrl('board')}
            onClick={(event) => navigateDashboardView(event, 'board')}
          >
            <Icon name="board" /> {t('Board')}
          </a>
          <a
            aria-current={view === 'schedule' ? 'page' : undefined}
            className={`dashboard-nav-item${view === 'schedule' ? ' is-active' : ''}`}
            href={dashboardUrl('schedule')}
            onClick={(event) => navigateDashboardView(event, 'schedule')}
          >
            <Icon name="calendar" /> {t('Schedule')}
          </a>
          <a
            aria-current={view === 'summary' ? 'page' : undefined}
            className={`dashboard-nav-item${view === 'summary' ? ' is-active' : ''}`}
            href={dashboardUrl('summary')}
            onClick={(event) => navigateDashboardView(event, 'summary')}
          >
            <Icon name="chart" /> {t('Summary')}
          </a>
        </nav>
        <section className="sidebar-board-list">
          <div aria-label={t('Favorite workspaces')} className="sidebar-favorites-list" role="group">
            <div className="sidebar-list-heading"><span>{t('Favorites')}</span></div>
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
            {!hasFavoriteWorkspaces && <p className="sidebar-favorites-empty">{t('Star a workspace to pin it here.')}</p>}
          </div>
          <div className="sidebar-list-heading">
            <span>{t('Workspaces')}</span>
            <button
              aria-label={t('Create workflow')}
              className="sidebar-create-group"
              onClick={() => {
                setWorkspaceCreateError('')
                setNewWorkspaceName('')
                setShowCreateWorkflow(true)
              }}
              title={t('Create workflow')}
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
              <span className="sidebar-archived-heading">{t('Archived spaces')}</span>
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
          onToggle={() => {
            if (notificationPanelOpen) markNotificationsAsSeen()
            else setNotificationPanelOpen(true)
          }}
          unreadCount={unreadNotificationCount}
          wrapperRef={notificationsRef}
        />
        <div className="dashboard-profile">
          <button aria-label={t('Edit profile')} className="dashboard-profile-trigger" onClick={() => setShowProfileSettings(true)} type="button">
            <ProfileAvatar user={user} />
          </button>
          <span className="profile-copy">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </span>
          <button aria-label={t('Sign out')} className="dashboard-icon-button profile-logout" onClick={logout} type="button">
            <Icon name="signOut" size={17} />
          </button>
        </div>
      </aside>

      <section className={`dashboard-main space-background-${selectedSpaceBackground}`}>
        <header className="dashboard-topbar">
          <div className="dashboard-breadcrumbs">
            <span>{t('Workspace')}</span><b>/</b><strong>{workspaceName}</strong><b>/</b><strong>{t(view === 'summary' ? 'Summary' : view === 'schedule' ? 'Schedule' : 'Board')}</strong>
          </div>
          <LanguageToggle language={language} onChange={onLanguageChange} />
        </header>

        <div className="dashboard-content">
          {invitations.length > 0 && (
            <section aria-label={t('Group invitations')} className="group-invitations" id="group-invitations">
              <div>
              <p className="dashboard-eyebrow">{t('You’re invited')}</p>
              <h2>{t('Join a group workspace')}</h2>
              </div>
              {invitations.map((invitation) => (
                <article className="group-invitation-card" key={invitation.id}>
                  <span><strong>{invitation.group.name}</strong><small>Invited by {invitation.inviter.name}</small></span>
                  <div>
                    <button className="dashboard-secondary-button" onClick={() => respondToInvitation(invitation, 'decline')} type="button">{t('Decline')}</button>
                    <button className="dashboard-primary-button" onClick={() => respondToInvitation(invitation, 'accept')} type="button">{t('Accept')}</button>
                  </div>
                </article>
              ))}
            </section>
          )}
          {isArchived && (
            <div className="archived-space-notice" role="status">
              <strong>{t('This space is archived and read-only.')}</strong>
              <span>{t(isSpaceAdmin ? 'Restore it from the space menu to resume work.' : 'Ask the space admin to restore it to resume work.')}</span>
            </div>
          )}
          <section className="dashboard-heading">
            <div>
              <p className="dashboard-eyebrow">{t(view === 'summary' ? 'Workspace summary' : selectedGroup ? `Group ${view === 'schedule' ? 'schedule' : 'board'}` : `Personal ${view === 'schedule' ? 'schedule' : 'board'}`)}</p>
              <h1>{workspaceName}</h1>
              <p className="dashboard-subtitle">
                {view === 'summary'
                  ? t('A snapshot of tasks, deadlines, and workload for this workspace.')
                  : view === 'schedule'
                    ? t('Plan the week ahead and keep upcoming deadlines in view.')
                    : selectedGroup ? t('Work together and keep every task moving.') : t('A clear view of what’s moving and what needs attention.')}
              </p>
            </div>
            {selectedGroup && (
              <button
                aria-expanded={showCollaborators}
                aria-haspopup="dialog"
                aria-label={t(`View all ${selectedGroup.members.length} collaborators`)}
                className="group-collaborators"
                onClick={() => setShowCollaborators(true)}
                type="button"
              >
                <div className="group-collaborator-avatars">
                  {selectedGroup.members.slice(0, 5).map((member) => (
                    <ProfileAvatar className="group-collaborator-avatar" key={member.id} title={member.name} user={member} />
                  ))}
                  {selectedGroup.members.length > 5 && <span className="group-collaborator-overflow">+{selectedGroup.members.length - 5}</span>}
                </div>
                <small>{selectedGroup.members.length} {t(selectedGroup.members.length === 1 ? 'collaborator' : 'collaborators')}</small>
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
                language={language}
                noDueDateCount={noDueDateCount}
                onEditTask={openTaskForm}
                onAttachmentsChange={updateTaskAttachments}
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
                nextWeekKey={nextWeekKey}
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
                aria-label={t('Search tasks')}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('Search tasks…')}
                type="search"
                value={search}
              />
              {search && <button aria-label={t('Clear search')} onClick={() => setSearch('')} type="button"><Icon name="close" size={15} /></button>}
            </label>
            <PriorityFilter language={language} onChange={setPriorityFilter} value={priorityFilter} />
            {workspaceActionsMenu}
            <button className="dashboard-primary-button add-task-button" disabled={isArchived} onClick={() => openTaskForm()} type="button">
              <Icon name="plus" size={17} /> {t('Add task')}
            </button>
          </section>

          {view === 'schedule'
            ? (
              <>
                <div className="schedule-week-toolbar">
                  <div className="schedule-week-navigation">
                    <button aria-label={t('Previous week')} className="schedule-week-arrow" onClick={() => setScheduleWeek((current) => {
                      const previous = new Date(current)
                      previous.setDate(previous.getDate() - 7)
                      return previous
                    })} type="button">‹</button>
                    <h2>{formatWeekRange(scheduleDays, language)}</h2>
                    <button aria-label={t('Next week')} className="schedule-week-arrow" onClick={() => setScheduleWeek((current) => {
                      const next = new Date(current)
                      next.setDate(next.getDate() + 7)
                      return next
                    })} type="button">›</button>
                  </div>
                  <button className="schedule-today-button" onClick={() => setScheduleWeek(startOfWeek(new Date()))} type="button">{t('Today')}</button>
                </div>
                <WeeklySchedule
                  canEditTask={canEditTask}
                  days={scheduleDays}
                  isArchived={isArchived}
                  onAddTask={(dueDate) => openTaskForm(null, 'todo', dueDate)}
                  onOpenTask={openTaskForm}
                  tasks={filteredTasks}
                  todayKey={todayKey}
                  language={language}
                />
              </>
            )
            : (
              <>
          <div className="board-hint">
            <span>{t('Drag a card to another column to update its status.')}</span>
            {(search || priorityFilter !== 'all') && <span>{filteredTasks.length} {t('matching')} {filteredTasks.length === 1 ? t('task') : t('tasks')}</span>}
          </div>

          <section aria-label="Kanban board" className="kanban-board">
            {columns.map((column) => {
              const columnTitle = t(column.title)
              const columnTasks = filteredTasks
                .filter((task) => task.status === column.id)
                .sort((first, second) => first.position - second.position || first.id - second.id)

              return (
                <section
                  aria-label={`${columnTitle}, ${columnTasks.length} ${t('tasks')}`}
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
                    <h2>{columnTitle}</h2>
                    <span className="column-task-count">{columnTasks.length}</span>
                    {(column.id !== 'done' || canMarkDone) && (
                      <button aria-label={`${t('Add task to')} ${columnTitle}`} className="column-add-button" disabled={isArchived} onClick={() => openTaskForm(null, column.id)} type="button">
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
                        language={language}
                        task={task}
                      />
                    ))}
                    {columnTasks.length === 0 && (
                      <div className="column-empty-state">
                        {search || priorityFilter !== 'all'
                          ? t('No matching tasks')
                          : isArchived
                            ? t('Archived column')
                            : column.id === 'done' && !canMarkDone
                              ? t('Only admins can move tasks here')
                              : t('Drop a task here')}
                      </div>
                    )}
                  </div>
                  {(column.id !== 'done' || canMarkDone) && (
                    <button className="column-add-task" disabled={isArchived} onClick={() => openTaskForm(null, column.id)} type="button">
                      <Icon name="plus" size={16} /> {t('Add task')}
                    </button>
                  )}
                </section>
              )
            })}
          </section>
              </>
            )}
              </>
            )}
        </div>
      </section>
      {draft && (
        <TaskModal
          allowAssignment={Boolean(selectedGroupId && isGroupAdmin)}
          autoAssignToUser={Boolean(selectedGroupId && !isGroupAdmin)}
          canMarkDone={canMarkDone}
          requiresReviewJustification={Boolean(
            selectedGroupId
            && isGroupAdmin
            && draft.id
            && draft.initial_status === 'review'
            && draft.status === 'todo',
          )}
          canDeleteTask={Boolean(!selectedGroupId || isGroupAdmin || Number(draft.assignee_id) === Number(user.id))}
          members={selectedGroup?.members || []}
          language={language}
          onClose={() => setDraft(null)}
          onDelete={deleteTask}
          onAttachmentsChange={updateTaskAttachments}
          onPendingFilesChange={updatePendingTaskFiles}
          onSave={saveTask}
          saving={saving}
          task={{ ...draft, onChange: updateDraft }}
        />
      )}
      {pendingReviewReturn && (
        <ReviewReturnModal
          onCancel={() => setPendingReviewReturn(null)}
          onSubmit={submitReviewReturn}
          saving={saving}
          task={pendingReviewReturn.task}
        />
      )}
      {selectedNotification && (
        <NotificationDetailModal
          notification={selectedNotification}
          onClose={() => setSelectedNotification(null)}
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
          onClose={() => setShowGroupSettings(false)}
          onInvite={inviteMember}
          onInviteEmailChange={(event) => setInviteEmail(event.target.value)}
          saving={groupSaving}
        />
      )}
      {showCollaborators && selectedGroup && (
        <CollaboratorsModal
          group={selectedGroup}
          isAdmin={isGroupAdmin}
          onClose={() => setShowCollaborators(false)}
          onRemoveMember={removeCollaborator}
          onTransferAdmin={transferGroupAdmin}
          saving={groupSaving}
          userId={user?.id}
        />
      )}
      {showLeaveConfirm && selectedGroup && (
        <LeaveSpaceModal
          group={selectedGroup}
          isAdmin={isGroupAdmin}
          onClose={() => setShowLeaveConfirm(false)}
          onSubmit={leaveSpace}
          onSuccessorChange={(event) => setLeaveSuccessorId(event.target.value)}
          saving={spaceSaving}
          successorId={leaveSuccessorId}
        />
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
      {showProfileSettings && (
        <ProfileSettingsModal
          onClose={() => setShowProfileSettings(false)}
          onSave={updateProfile}
          saving={profileSaving}
          user={user}
        />
      )}
    </main>
  )
}

export default DashboardPage
