<p align="center"><a href="https://laravel.com" target="_blank"><img src="https://raw.githubusercontent.com/laravel/art/master/logo-lockup/5%20SVG/2%20CMYK/1%20Full%20Color/laravel-logolockup-cmyk-red.svg" width="400" alt="Laravel Logo"></a></p>

<p align="center">
<a href="https://github.com/laravel/framework/actions"><img src="https://github.com/laravel/framework/workflows/tests/badge.svg" alt="Build Status"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/dt/laravel/framework" alt="Total Downloads"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/v/laravel/framework" alt="Latest Stable Version"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/l/laravel/framework" alt="License"></a>
</p>

## Taskio authentication

The React app in `../KanbanProject` uses this Laravel app as its API. SQLite is configured in `.env`, and `database/database.sqlite` stores accounts, social identities, and sessions.

Start the backend and frontend in separate terminals from the repository root:

```powershell
cd backend
.\serve.ps1
```

The project server script sets PHP's upload limit so files up to Taskio's 20 MB attachment limit can reach the API.

```powershell
cd KanbanProject
npm run dev
```

The frontend API base URL is `VITE_API_BASE_URL` in `KanbanProject/.env.local` (copy the value from its `.env.example`). Keep provider secrets only in `backend/.env`; never add them to a `VITE_` variable.

After sign-in, Taskio opens the authenticated Kanban dashboard. Use **Add collaborator** to share the Product launch workspace with an existing Taskio account. The first invitation moves the owner's current tasks into that workspace; invitees see it in their workspace selector only after accepting the in-app invitation. The workspace owner starts as admin, can transfer that role to an accepted member, and can assign tasks to accepted collaborators. Group members can manage task details and move tasks across the board.

The space actions menu supports per-member starred spaces and background and rename settings. Admins can archive a space (it stays visible under **Archived spaces** and becomes read-only until restored) or permanently delete it. Deleting a space removes its tasks and memberships; the UI requires typing the space name to confirm.

To enable Google and GitHub sign-in, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, and `GITHUB_CLIENT_SECRET` in `backend/.env`. Register these callback URLs with the provider apps:

- Google: `http://localhost:8000/auth/google/callback`
- GitHub: `http://localhost:8000/auth/github/callback`

Set `FRONTEND_URL` to the exact frontend origin so CORS and OAuth redirects match it. Run `php artisan migrate` after changing or pulling migrations, and run `php artisan storage:link` to serve uploaded profile photos.

## About Laravel

Laravel is a web application framework with expressive, elegant syntax. We believe development must be an enjoyable and creative experience to be truly fulfilling. Laravel takes the pain out of development by easing common tasks used in many web projects, such as:

- [Simple, fast routing engine](https://laravel.com/docs/routing).
- [Powerful dependency injection container](https://laravel.com/docs/container).
- Multiple back-ends for [session](https://laravel.com/docs/session) and [cache](https://laravel.com/docs/cache) storage.
- Expressive, intuitive [database ORM](https://laravel.com/docs/eloquent).
- Database agnostic [schema migrations](https://laravel.com/docs/migrations).
- [Robust background job processing](https://laravel.com/docs/queues).
- [Real-time event broadcasting](https://laravel.com/docs/broadcasting).

Laravel is accessible, powerful, and provides tools required for large, robust applications.

## Learning Laravel

Laravel has the most extensive and thorough [documentation](https://laravel.com/docs) and video tutorial library of all modern web application frameworks, making it a breeze to get started with the framework.

In addition, [Laracasts](https://laracasts.com) contains thousands of video tutorials on a range of topics including Laravel, modern PHP, unit testing, and JavaScript. Boost your skills by digging into our comprehensive video library.

You can also watch bite-sized lessons with real-world projects on [Laravel Learn](https://laravel.com/learn), where you will be guided through building a Laravel application from scratch while learning PHP fundamentals.

## Agentic Development

Laravel's predictable structure and conventions make it ideal for AI coding agents like Claude Code, Cursor, and GitHub Copilot. Install [Laravel Boost](https://laravel.com/docs/ai) to supercharge your AI workflow:

```bash
composer require laravel/boost --dev

php artisan boost:install
```

Boost provides your agent 15+ tools and skills that help agents build Laravel applications while following best practices.

## Contributing

Thank you for considering contributing to the Laravel framework! The contribution guide can be found in the [Laravel documentation](https://laravel.com/docs/contributions).

## Code of Conduct

In order to ensure that the Laravel community is welcoming to all, please review and abide by the [Code of Conduct](https://laravel.com/docs/contributions#code-of-conduct).

## Security Vulnerabilities

If you discover a security vulnerability within Laravel, please send an e-mail to Taylor Otwell via [taylor@laravel.com](mailto:taylor@laravel.com). All security vulnerabilities will be promptly addressed.

## License

The Laravel framework is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
