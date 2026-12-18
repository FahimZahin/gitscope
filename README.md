# GitScope

### GitHub Analytics Dashboard

GitScope is a full-stack developer analytics platform designed
to explore GitHub profiles, repository performance, contribution
patterns and programming language usage.

## Project Status

Under active development.

## Technology Stack

| Technology | Purpose |
|---|---|
| React | User interface |
| TypeScript | Type safety |
| Vite | Frontend development |
| Java 21 | Backend development |
| Spring Boot | REST API |
| Maven | Dependency management |
| Oxlint | Code quality |
| JUnit | Backend testing |

## Development Roadmap

- [x] Project initialization
- [x] React and TypeScript setup
- [x] Spring Boot setup
- [x] Development proxy configuration
- [ ] Responsive dashboard
- [ ] Dark and light themes
- [ ] GitHub API integration
- [ ] Developer profile analytics
- [ ] Repository analytics
- [ ] Contribution heatmap
- [ ] Programming language analytics
- [ ] Commit frequency analysis
- [ ] Developer comparison
- [ ] GitHub authentication
- [ ] PostgreSQL integration
- [ ] Exportable reports
- [ ] CI/CD automation
- [ ] Production deployment

## Project Structure

    gitscope/
        frontend/       React application
        backend/        Spring Boot application
        database/       Planned database scripts
        docs/           Planned documentation
        scripts/        Planned automation scripts

## Getting Started

### Prerequisites

- Java 21
- Node.js
- npm
- Git

### Clone Repository

    git clone https://github.com/FahimZahin/gitscope.git
    cd gitscope

### Start Backend

From the repository root, run the following commands.

    Set-Location backend
    .\mvnw.cmd spring-boot:run

### Start Frontend

Open another terminal at the repository root.

    Set-Location frontend
    npm.cmd ci
    npm.cmd run dev

## Local Development

| Service | Address |
|---|---|
| Frontend | http://127.0.0.1:5174 |
| Backend | http://127.0.0.1:8082 |
| Health Check | http://127.0.0.1:8082/actuator/health |

## Testing

Run frontend verification from the frontend directory.

    npm.cmd run lint
    npm.cmd run build

Run backend verification from the backend directory.

    .\mvnw.cmd clean verify

## Author

**FahimZahin**

[GitHub Profile](https://github.com/FahimZahin)
