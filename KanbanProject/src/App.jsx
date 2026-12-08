import { useEffect, useState } from 'react'
import taskioLogo from './assets/logo.png'
import DashboardPage from './DashboardPage.jsx'
import { API_BASE_URL, apiRequest, ensureCsrfCookie } from './lib/api'
import LanguageToggle from './LanguageToggle.jsx'
import { translate } from './i18n.js'
import { useLanguage } from './useLanguage.js'
import './App.css'

const iconPaths = {
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  check: <path d="m5 12 4 4L19 6" />,
  calendar: <><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  milestone: <><path d="M5 21V4" /><path d="m5 4 14 2-4 4 4 4-14 2" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  close: <><path d="m18 6-12 12M6 6l12 12" /></>,
}

function Icon({ name, size = 20 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconPaths[name]}
    </svg>
  )
}

function BrandLogo({ className = 'brand-logo' }) {
  return <img alt="Taskio" className={className} src={taskioLogo} />
}

function GetStartedLink({ className, language = 'en' }) {
  return <a className={`get-started-link ${className}`} href="/signup">{translate(language, 'Get Started')}</a>
}

const boardColumns = [
  {
    name: 'To Do',
    status: 'todo',
    tasks: [
      { title: 'Outline launch requirements', label: 'Planning', priority: 'High', owner: 'AM', due: 'Due Jun 18' },
      { title: 'Gather customer feedback', label: 'Research', priority: 'Normal', owner: 'JK', due: 'Due Jun 20' },
    ],
  },
  {
    name: 'In Progress',
    status: 'progress',
    tasks: [
      { title: 'Build onboarding flow', label: 'Development', priority: 'High', owner: 'LS', due: 'Due Jun 21' },
    ],
  },
  {
    name: 'In Review',
    status: 'review',
    tasks: [
      { title: 'Review landing page copy', label: 'Content', priority: 'Normal', owner: 'RD', due: 'Due Jun 22' },
    ],
  },
  {
    name: 'Done',
    status: 'done',
    tasks: [
      { title: 'Confirm project scope', label: 'Planning', priority: 'Normal', owner: 'AM', due: 'Completed' },
    ],
  },
]

const productTabs = [
  {
    id: 'projects',
    label: 'Projects',
    heading: 'See the whole project at a glance.',
    description: 'Bring active work, recent updates, and upcoming deadlines into one clear view.',
    preview: 'projects',
  },
  {
    id: 'kanban',
    label: 'Kanban Board',
    heading: 'Move every task forward.',
    description: 'Organize work by stage and keep task owners, priorities, and due dates visible.',
    preview: 'kanban',
  },
  {
    id: 'team',
    label: 'Team Collaboration',
    heading: 'Keep people and work connected.',
    description: 'Assign an owner and keep useful discussion beside the task it belongs to.',
    preview: 'team',
  },
  {
    id: 'milestones',
    label: 'Milestones',
    heading: 'Stay focused on what comes next.',
    description: 'Track important checkpoints and see which milestones are complete or upcoming.',
    preview: 'milestones',
  },
]

const workflowSteps = [
  { title: 'Create your project.', description: 'Set a goal and key deadline.' },
  { title: 'Organize tasks and assign your team.', description: 'Give every task a clear owner.' },
  { title: 'Track progress and reach your milestones.', description: 'See what is done and what is next.' },
]

function TaskCard({ task }) {
  return (
    <article className="task-card">
      <div className="task-title">{task.title}</div>
      <div className="task-label-row">
        <span className="task-tag">{task.label}</span>
        <span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
      </div>
      <div className="task-meta">
        <span className={`avatar avatar-${task.owner}`} aria-label={`Assigned to ${task.owner}`}>{task.owner}</span>
        <span className="task-date"><Icon name="calendar" size={12} />{task.due}</span>
      </div>
    </article>
  )
}

function BoardPreview({ compact = false }) {
  return (
    <div className={`app-window ${compact ? 'compact-board' : ''}`} role="img" aria-label="Taskio Kanban board with tasks in To Do, In Progress, In Review, and Done">
      <div className="window-top">
        <div className="window-dots"><i /><i /><i /></div>
        <div className="window-address">app.taskio.com</div>
        <span className="window-more">···</span>
      </div>
      <div className="workspace">
        <aside className="sidebar">
          <div className="sidebar-brand"><BrandLogo className="sidebar-brand-logo" /><span className="sidebar-chevron">⌄</span></div>
          <div className="sidebar-section">Workspace</div>
          <div className="side-link">Dashboard</div>
          <div className="side-link selected">Website refresh</div>
          <div className="side-link">My tasks</div>
          <div className="sidebar-section projects-label">Projects <span>+</span></div>
          <div className="project-link"><b className="project-dot dot-pink" /> Product launch</div>
          <div className="project-link"><b className="project-dot dot-navy" /> Mobile app</div>
          <div className="sidebar-bottom"><span>Team workspace</span><div className="profile-pic">AM</div></div>
        </aside>
        <div className="board-main">
          <div className="board-heading">
            <div><h3>Website refresh</h3><p>Plan, build, and review the new website.</p></div>
            <div className="board-people" aria-label="Project members">
              <span className="avatar avatar-AM">AM</span><span className="avatar avatar-JK">JK</span><span className="avatar avatar-LS">LS</span>
              <span className="member-count">+2</span>
            </div>
          </div>
          <div className="board-toolbar">
            <div className="board-tabs"><span className="active-tab">Board</span><span>List</span><span>Timeline</span></div>
            <div className="toolbar-actions"><span>Filter</span><button>＋ Add task</button></div>
          </div>
          <div className="kanban">
            {boardColumns.map((column) => (
              <div className="kanban-column" key={column.status}>
                <div className="column-heading"><span className={`status-dot status-${column.status}`} />{column.name}<span className="column-count">{column.tasks.length}</span></div>
                {column.tasks.map((task) => <TaskCard task={task} key={task.title} />)}
                <div className="add-task">＋ Add task</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function DashboardPreview() {
  return (
    <div className="dashboard-preview" role="img" aria-label="Project dashboard showing active projects, recent activity, and deadlines">
      <div className="preview-heading"><h3>Project overview</h3><span className="preview-date">This week <span>⌄</span></span></div>
      <div className="overview-strip">
        <div><span>Active projects</span><b>Website refresh</b><small>Product launch</small></div>
        <div><span>Completed tasks</span><b>Approve wireframes</b><small>Completed today</small></div>
        <div><span>Upcoming deadline</span><b>Design review</b><small>Due Thursday</small></div>
        <div><span>Overdue work</span><b>Review mobile content</b><small>Needs attention</small></div>
      </div>
      <div className="dashboard-list-title"><b>Recent project activity</b><span>View projects <Icon name="arrow" size={12} /></span></div>
      <div className="dashboard-row"><span className="project-symbol">W</span><span><b>Website refresh</b><small>Last updated today</small></span><span className="dashboard-status">In progress</span></div>
      <div className="dashboard-row"><span className="project-symbol">P</span><span><b>Product launch</b><small>Next milestone: Content review</small></span><span className="dashboard-status status-text-review">In review</span></div>
    </div>
  )
}

function TaskDetailsPreview() {
  return (
    <div className="task-details-preview" role="img" aria-label="Task details with an assignee, priority, deadline, subtasks, and comment">
      <div className="task-detail-top"><span className="detail-project">Website refresh <span>/</span> Tasks</span><span>···</span></div>
      <span className="task-detail-status"><i /> In progress</span>
      <h3>Prepare homepage content</h3>
      <p className="task-detail-description">Gather the approved copy and assets for the new homepage.</p>
      <div className="task-attributes">
        <div><span>Assignee</span><b><i className="avatar avatar-JK">JK</i> Jordan Kim</b></div>
        <div><span>Priority</span><b className="priority-high-text">↑ High</b></div>
        <div><span>Due date</span><b><Icon name="calendar" size={13} /> Jun 21</b></div>
      </div>
      <div className="subtask-heading"><b>Subtasks</b><span>2 of 3 complete</span></div>
      <div className="subtask-row"><span className="subtask-checked"><Icon name="check" size={11} /></span><span>Collect product screenshots</span></div>
      <div className="subtask-row"><span className="subtask-checked"><Icon name="check" size={11} /></span><span>Review brand guidelines</span></div>
      <div className="subtask-row"><span className="subtask-empty" /><span>Get final copy approval</span></div>
      <div className="task-comment"><span className="avatar avatar-AM">AM</span><p><b>Alex Morgan</b> <span>· 2 hours ago</span><small>Added the latest draft for review.</small></p></div>
    </div>
  )
}

function MilestonePreview() {
  const milestones = [
    { title: 'Project kickoff', date: 'Jun 10', state: 'complete' },
    { title: 'Design approved', date: 'Jun 18', state: 'complete' },
    { title: 'Content review', date: 'Jun 24', state: 'current' },
    { title: 'Website launch', date: 'Jul 02', state: 'upcoming' },
  ]

  return (
    <div className="milestone-preview" role="img" aria-label="Project milestones showing completed, current, and upcoming work">
      <div className="milestone-preview-head"><h3>Project milestones</h3><Icon name="milestone" size={18} /></div>
      <div className="milestone-track">
        {milestones.map((milestone) => (
          <div className={`milestone-row milestone-${milestone.state}`} key={milestone.title}>
            <span className="milestone-node">{milestone.state === 'complete' ? <Icon name="check" size={12} /> : null}</span>
            <div><b>{milestone.title}</b><small>{milestone.date}</small></div>
            <span className="milestone-state">{milestone.state === 'complete' ? 'Complete' : milestone.state === 'current' ? 'In progress' : 'Upcoming'}</span>
          </div>
        ))}
      </div>
      <div className="milestone-footer"><span>Project progress</span><span className="milestone-progress-track"><i /></span><b>On track</b></div>
    </div>
  )
}

function ProductPreview({ type }) {
  if (type === 'projects') return <DashboardPreview />
  if (type === 'kanban') return <BoardPreview compact />
  if (type === 'team') return <TaskDetailsPreview />
  return <MilestonePreview />
}

function getOAuthErrorNotice() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('signed_out') === '1') return 'You have been signed out.'

  const oauthError = params.get('oauth_error')
  if (!oauthError) return ''

  const provider = params.get('provider') === 'github' ? 'GitHub' : 'Google'
  const messages = {
    not_configured: `${provider} sign-in needs credentials configured in the backend .env file.`,
    email_unverified: `${provider} did not provide a verified email address.`,
    cancelled: `${provider} sign-in was canceled.`,
    invalid_state: `${provider} sign-in could not be verified. Please try again.`,
    failed: `${provider} sign-in could not be completed. Please try again.`,
  }

  return messages[oauthError] || `${provider} sign-in could not be completed. Please try again.`
}

function AuthPage({ isSignup, onNavigate }) {
  const [showPassword, setShowPassword] = useState(false)
  const [toast, setToast] = useState(() => {
    const message = getOAuthErrorNotice()
    return message ? { message, type: 'error' } : null
  })
  const [currentUser, setCurrentUser] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const notify = (message, type = 'error') => {
    setToast(message ? { message, type } : null)
  }

  useEffect(() => {
    if (!toast) return undefined

    const timeoutId = window.setTimeout(() => setToast(null), 6000)
    return () => window.clearTimeout(timeoutId)
  }, [toast])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const oauthError = params.get('oauth_error')
    const callbackSucceeded = params.get('auth') === 'success'
    const signedOut = params.get('signed_out') === '1'

    if (oauthError || callbackSucceeded || signedOut) {
      window.history.replaceState(
        window.history.state,
        '',
        `${window.location.pathname}${window.location.hash}`,
      )
    }

    let active = true
    apiRequest('/api/user')
      .then(({ user }) => {
        if (active && user) window.location.replace('/dashboard')
      })
      .catch((error) => {
        if (!active) return
        if (error.status === 401) {
          if (callbackSucceeded) {
            notify('Sign-in returned from the provider, but the session could not be established. Please try again.')
          }
          return
        }
        notify(error.message)
      })

    return () => {
      active = false
    }
  }, [])

  const handleSwitch = (event, nextPath) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    setShowPassword(false)
    notify('')
    onNavigate(event, nextPath)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const values = Object.fromEntries(formData.entries())

    if (isSignup && values.password !== values.password_confirmation) {
      notify('Those passwords don’t match. Please try again.')
      return
    }

    setIsSubmitting(true)

    try {
      await ensureCsrfCookie()
      const response = await apiRequest(isSignup ? '/api/register' : '/api/login', {
        method: 'POST',
        body: JSON.stringify(isSignup
          ? {
              name: values.name,
              email: values.email,
              password: values.password,
              password_confirmation: values.password_confirmation,
            }
          : {
              email: values.email,
              password: values.password,
              remember: formData.has('remember'),
            }),
      })

      setCurrentUser(response.user)
      notify('')
      window.location.assign('/dashboard')
    } catch (error) {
      notify(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleLogout = async () => {
    setIsSubmitting(true)

    try {
      await ensureCsrfCookie()
      await apiRequest('/api/logout', { method: 'POST' })
      setCurrentUser(null)
      notify('You have been signed out.', 'success')
    } catch (error) {
      notify(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const socialLoginUrl = (provider) => {
    const url = new URL(`${API_BASE_URL}/auth/${provider}/redirect`)
    url.searchParams.set('mode', isSignup ? 'signup' : 'login')
    return url.toString()
  }

  return (
    <main className={`auth-page${isSignup ? ' is-signup' : ''}`}>
      {toast && (
        <div
          aria-atomic="true"
          aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
          className={`auth-toast auth-toast-${toast.type}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
        >
          <p>{toast.message}</p>
          <button aria-label="Dismiss notification" onClick={() => notify('')} type="button">×</button>
        </div>
      )}
      <section className="auth-form-panel" aria-labelledby="auth-title">
        <div className="auth-form-wrap" key={isSignup ? 'signup-form' : 'login-form'}>
          <h1 id="auth-title">{isSignup ? 'Make room for great work.' : 'Welcome back.'}</h1>
          <p className="auth-intro">
            {isSignup
              ? 'Bring your projects, people, and plans together in one calm workspace.'
              : 'Sign in to pick up where your projects left off.'}
          </p>

          {currentUser ? (
            <div className="auth-signed-in">
              <p>Signed in as <strong>{currentUser.email}</strong></p>
              <button className="auth-submit" disabled={isSubmitting} onClick={handleLogout} type="button">
                {isSubmitting ? 'Signing out…' : 'Sign out'}
              </button>
              <a href="/dashboard">Open dashboard</a>
            </div>
          ) : (
            <>
              <form className="auth-form" onSubmit={handleSubmit}>
                {isSignup && (
                  <label className="auth-field">
                    <span>Your name</span>
                    <input autoComplete="name" name="name" placeholder="e.g. Alex Morgan" required />
                  </label>
                )}
                <label className="auth-field">
                  <span>Email address</span>
                  <input autoComplete="email" name="email" placeholder="you@company.com" required type="email" />
                </label>
                <label className="auth-field">
                  <span>Password</span>
                  <span className="auth-password-wrap">
                    <input
                      autoComplete={isSignup ? 'new-password' : 'current-password'}
                      minLength={8}
                      name="password"
                      placeholder="At least 8 characters"
                      required
                      type={showPassword ? 'text' : 'password'}
                    />
                    <button
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="auth-password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      type="button"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </span>
                </label>
                {isSignup && (
                  <label className="auth-field">
                    <span>Confirm password</span>
                    <input
                      autoComplete="new-password"
                      minLength={8}
                      name="password_confirmation"
                      placeholder="Enter your password again"
                      required
                      type={showPassword ? 'text' : 'password'}
                    />
                  </label>
                )}
                {!isSignup && (
                  <div className="auth-form-options">
                    <label className="auth-checkbox"><input name="remember" type="checkbox" /> Remember me</label>
                    <button
                      className="auth-forgot"
                      onClick={() => notify('Password reset is not set up yet.')}
                      type="button"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
                <button className="auth-submit" disabled={isSubmitting} type="submit">
                  {isSubmitting
                    ? (isSignup ? 'Creating account…' : 'Signing in…')
                    : (isSignup ? 'Create your workspace' : 'Sign in to Taskio')}
                </button>
              </form>

              <div className="auth-divider"><span>or</span></div>
              <div className="auth-social-buttons">
                <div className="auth-social-option">
                  <a
                    aria-label={isSignup ? 'Sign up with Google' : 'Continue with Google'}
                    className="auth-provider-button google-provider-button"
                    href={socialLoginUrl('google')}
                    title={isSignup ? 'Sign up with Google' : 'Continue with Google'}
                  >
                    <svg aria-hidden="true" viewBox="0 0 48 48">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6c4.51-4.18 7.07-10.46 7.07-17.65Z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.89 2.3-8.18 2.3-6.29 0-11.62-4.25-13.53-9.98l-8 6.19C6.45 42.62 14.54 48 24 48Z" />
                      <path fill="#FBBC05" d="M10.47 28.52A14.4 14.4 0 0 1 9.7 24c0-1.57.27-3.09.77-4.52l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.92 7.55 2.56 10.71l7.91-6.19Z" />
                    </svg>
                  </a>
                  <span className="auth-social-label">Google</span>
                </div>
                <div className="auth-social-option">
                  <a
                    aria-label={isSignup ? 'Sign up with GitHub' : 'Continue with GitHub'}
                    className="auth-provider-button github-provider-button"
                    href={socialLoginUrl('github')}
                    title={isSignup ? 'Sign up with GitHub' : 'Continue with GitHub'}
                  >
                    <svg aria-hidden="true" viewBox="0 0 16 16">
                      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.21-.01 1.38 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
                    </svg>
                  </a>
                  <span className="auth-social-label">GitHub</span>
                </div>
              </div>
            </>
          )}
          {!currentUser && (
            <p className="auth-switch">
              {isSignup ? 'Already have a workspace?' : 'New to Taskio?'}
              {' '}
              <a
                href={isSignup ? '/login' : '/signup'}
                onClick={(event) => handleSwitch(event, isSignup ? '/login' : '/signup')}
              >
                {isSignup ? 'Sign in' : 'Create an account'}
              </a>
            </p>
          )}
        </div>
      </section>

      <aside className="auth-showcase" aria-label="Taskio project management">
        <div className="auth-showcase-content" key={isSignup ? 'signup-showcase' : 'login-showcase'}>
          <BrandLogo className="auth-showcase-logo" />
          <h2>Work flows better together.</h2>
          <p className="auth-showcase-copy">A calmer space for projects, tasks, and your team.</p>
        </div>
      </aside>
    </main>
  )
}

function LandingPage({ language, onLanguageChange }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeProductIndex, setActiveProductIndex] = useState(0)
  const activeProduct = productTabs[activeProductIndex]
  const t = (text) => translate(language, text)

  useEffect(() => {
    const revealTargets = document.querySelectorAll('[data-scroll-reveal]')

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      revealTargets.forEach((target) => target.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        currentObserver.unobserve(entry.target)
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' })

    revealTargets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [])

  const handleTabKeyDown = (event, index) => {
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % productTabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (index + productTabs.length - 1) % productTabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = productTabs.length - 1
    else return

    event.preventDefault()
    setActiveProductIndex(nextIndex)
    document.getElementById(`product-tab-${nextIndex}`)?.focus()
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="wordmark" href="#home" aria-label="Taskio home">
          <BrandLogo />
        </a>
        <button
          className="mobile-menu-toggle"
          aria-label={t(menuOpen ? 'Close menu' : 'Open menu')}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
        <nav className={`main-nav ${menuOpen ? 'nav-open' : ''}`} id="primary-navigation" aria-label={t('Account navigation')}>
          <div className="mobile-nav-actions">
            <a className="nav-login" href="/login">{t('Log In')}</a>
            <GetStartedLink className="button button-primary" language={language} />
          </div>
        </nav>
        <div className="header-actions">
          <LanguageToggle language={language} onChange={onLanguageChange} />
          <a className="nav-login" href="/login">{t('Log In')}</a>
          <GetStartedLink className="button button-primary header-cta" language={language} />
        </div>
      </header>

      <main>
        <section className="hero-section" id="home">
          <div className="hero-inner">
            <div className="hero-copy page-enter">
              <h1>{t('Plan projects.')}<br />{t('Organize tasks.')}<br />{t('Deliver together.')}</h1>
              <p>{t("Manage your projects, assign tasks, and track your team's progress in one collaborative workspace.")}</p>
              <div className="hero-actions">
                <GetStartedLink className="button button-primary button-large" language={language} />
                <a href="#how-it-works" className="button button-secondary button-large button-static">{t('See How It Works')}</a>
              </div>
            </div>
            <div className="hero-visual page-enter page-enter-delay">
              <BoardPreview />
            </div>
          </div>
        </section>

        <section className="product-section" id="product" aria-labelledby="product-title">
          <div className="section-shell" data-scroll-reveal>
            <div className="product-heading">
              <h2 id="product-title">{t('Everything you need to move work forward.')}</h2>
            </div>
            <div className="product-tabs" role="tablist" aria-label="Taskio product features">
              {productTabs.map((tab, index) => (
                <button
                  aria-controls="product-panel"
                  aria-selected={activeProductIndex === index}
                  className={`product-tab ${activeProductIndex === index ? 'active' : ''}`}
                  id={`product-tab-${index}`}
                  key={tab.id}
                  onClick={() => setActiveProductIndex(index)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  role="tab"
                  tabIndex={activeProductIndex === index ? 0 : -1}
                  type="button"
                >
                  {t(tab.label)}
                </button>
              ))}
            </div>
            <div
              aria-labelledby={`product-tab-${activeProductIndex}`}
              className="product-panel"
              id="product-panel"
              key={activeProduct.id}
              role="tabpanel"
              tabIndex={0}
            >
              <div className="product-copy">
                <h3>{t(activeProduct.heading)}</h3>
                <p>{t(activeProduct.description)}</p>
              </div>
              <div className="product-preview">
                <ProductPreview type={activeProduct.preview} />
              </div>
            </div>
          </div>
        </section>

        <section className="collaboration-section" aria-labelledby="collaboration-title">
          <div className="section-shell collaboration-layout" data-scroll-reveal>
            <div className="collaboration-visual">
              <TaskDetailsPreview />
            </div>
            <div className="collaboration-copy">
              <h2 id="collaboration-title">{t('Keep everyone on the same page.')}</h2>
              <p>{t('Give every task a clear owner and keep the details your team needs close to the work.')}</p>
              <ul>
                <li>{t('Know who is responsible for every task.')}</li>
                <li>{t('Keep progress and deadlines visible.')}</li>
                <li>{t("Keep your team's work and conversations organized.")}</li>
              </ul>
              <GetStartedLink className="text-link" language={language} />
            </div>
          </div>
        </section>

        <section className="workflow-section" id="how-it-works" aria-labelledby="workflow-title">
          <div className="section-shell" data-scroll-reveal>
            <div className="workflow-heading">
              <h2 id="workflow-title">{t('From idea to done.')}</h2>
              <p>{t('Three clear steps help your team move from a project goal to completed work.')}</p>
            </div>
            <ol className="workflow-timeline">
              {workflowSteps.map((step, index) => (
                <li className="workflow-step" key={step.title}>
                  <span className="workflow-number">0{index + 1}</span>
                  <div className="workflow-copy"><h3>{t(step.title)}</h3><p>{t(step.description)}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="final-cta" aria-labelledby="final-cta-title">
          <div className="section-shell final-cta-inner" data-scroll-reveal>
            <h2 id="final-cta-title">{t('Your next project starts here.')}</h2>
            <div className="final-cta-actions">
              <GetStartedLink className="button button-primary button-large" language={language} />
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="section-shell footer-inner">
          <div className="footer-main">
            <div className="footer-brand">
              <a className="wordmark" href="#home"><BrandLogo /></a>
              <p>{t('Projects, tasks, and teamwork in one workspace.')}</p>
            </div>
            <nav className="footer-links" aria-label="Footer navigation">
              <span className="footer-links-label">{t('Explore')}</span>
              <a href="#product">{t('Projects')}</a>
              <a href="#how-it-works">{t('How It Works')}</a>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  )
}

function App() {
  const [language, changeLanguage] = useLanguage()
  const [location, setLocation] = useState(() => `${window.location.pathname.replace(/\/+$/, '') || '/'}${window.location.search}`)
  const pathname = location.split('?')[0]

  useEffect(() => {
    document.documentElement.lang = language
    document.title = translate(language, 'Taskio — Plan projects, organize tasks, deliver together')
  }, [language])

  useEffect(() => {
    const handlePopState = () => setLocation(`${window.location.pathname.replace(/\/+$/, '') || '/'}${window.location.search}`)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigateAuth = (event, nextPath) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (nextPath === pathname) return

    window.history.pushState({}, '', nextPath)
    setLocation(nextPath)
  }

  const navigateDashboard = (nextLocation, replace = false) => {
    if (replace) window.history.replaceState({}, '', nextLocation)
    else window.history.pushState({}, '', nextLocation)
    setLocation(nextLocation)
  }

  if (pathname === '/login' || pathname === '/signup') {
    return <AuthPage isSignup={pathname === '/signup'} onNavigate={navigateAuth} />
  }

  if (pathname === '/dashboard' || pathname === '/dashboard/summary' || pathname === '/dashboard/schedule') {
    const routeParams = new URLSearchParams(location.slice(pathname.length))
    const routeWorkspace = routeParams.get('group_id') || (routeParams.get('workspace') === 'personal' ? 'personal' : '')
    const initialView = pathname === '/dashboard/summary' ? 'summary' : pathname === '/dashboard/schedule' ? 'schedule' : 'board'
    return <DashboardPage initialView={initialView} language={language} onLanguageChange={changeLanguage} onNavigate={navigateDashboard} routeWorkspace={routeWorkspace} />
  }

  return <LandingPage language={language} onLanguageChange={changeLanguage} />
}

export default App
