# Sports Performance Tracker

A full-stack web application designed to help athletes record workouts, monitor training progress, manage fitness goals, and analyze sports performance.

**Live Demo:** https://sports-performance-tracker-76iw.onrender.com

## Application Screenshots

### Dashboard
![Dashboard](Screenshot/dashboard.png)

### Workout Tracking
![Workout Tracking](Screenshot/workouts.png)

### Performance Analytics
![Performance Analytics](Screenshot/analytics.png)

### Training Goals
![Training Goals](Screenshot/goals.png)


## Features

- **Workout Tracking:** Record workout details such as distance, duration, workout type, and pace.
- **Performance Analytics:** Monitor training progress through weekly, monthly, and yearly analytics.
- **Training Goals:** Set fitness goals and track progress.
- **Athlete Insights:** Get performance insights based on workout history and statistics.
- **Athlete Profile:** Manage athlete information.
- **CSV Export:** Export workout data for further analysis.
- **User Authentication:** Secure account registration and login.
- **Persistent Database:** Store user and workout information using PostgreSQL.

## Tech Stack

**Frontend**
- React
- Vite
- JavaScript
- CSS

**Backend**
- Node.js
- Express.js
- REST APIs

**Database**
- PostgreSQL

**Tools & Deployment**
- Git and GitHub
- Render
- Neon PostgreSQL

## Project Architecture

- `client/` – Frontend application
- `server/` – Backend APIs, authentication, and database operations
- `shared/` – Shared utility functions and performance metrics

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/ankurengineer/sports-performance-tracker.git
cd sports-performance-tracker
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the root directory using `.env.example` as a reference.

Configure the required database connection and other environment variables.

Never upload your `.env` file or database credentials to GitHub.

### 4. Run the application

```bash
npm run dev
```

### 5. Build for production

```bash
npm run build
```

## Testing

The project includes automated tests for API functionality, authentication, validation, workout operations, and performance metrics.

## Deployment

- **Frontend and Backend:** Render
- **Database:** Neon PostgreSQL

## Live Application

https://sports-performance-tracker-76iw.onrender.com

## Author

**Ankur**

B.Tech – Electronics and Communication Engineering

GitHub: https://github.com/ankurengineer