# FinTrackr

A privacy-first personal management dashboard for tracking finances, tasks, goals, and notes—all stored locally on your device.

## 🎯 Features

- **💰 Finance Tracking** - Monitor income, expenses, and spending by category with visual breakdowns
- **✅ Task Management** - Create, track, and manage your daily tasks with priority and status
- **🎯 Goal Monitoring** - Set and track progress toward your personal and financial goals
- **📝 Notes** - Store quick notes and ideas securely
- **📊 Dashboard** - Real-time overview of your balance, expenses, tasks, and goal progress
- **📈 Analytics** - 6-month income and expense trends
- **🌙 Dark Mode** - Respects your system theme preference
- **⚡ Lightning Fast** - Vanilla JavaScript—no external dependencies for core functionality

## 🔒 Security & Privacy

**Your data is yours alone.**

- ✅ **100% Local Storage** - All data is stored in your browser's localStorage only. No data is sent to any server.
- ✅ **No Account Required** - Use immediately without creating an account or providing personal information.
- ✅ **No Tracking** - No analytics, no cookies, no telemetry.
- ✅ **Open Source** - Code is transparent and auditable.
- ✅ **HTTPS Recommended** - When self-hosting, use HTTPS to protect data in transit.
- ✅ **Browser Cache Only** - Data persists only in your browser; clearing cache will clear data.

### Data Storage

Data is stored using browser `localStorage`:
- Finance transactions
- Tasks and goals
- Notes
- Settings and preferences
- Activity logs

**Important:** LocalStorage is vulnerable if your device is compromised. For sensitive data, consider additional encryption at the application level.


## 📋 Usage

### Dashboard
- View your financial balance, monthly expenses, pending tasks, and goal progress at a glance
- See 6-month spending trends and category breakdowns

### Finance Tab
- Add income and expense transactions with date and category
- Categorize spending: Food, Travel, Bills, Shopping, Entertainment, Health, Education, Salary, Investment, Other
- View total income, expenses, and net balance
- Edit or delete transactions

### Tasks Tab
- Create tasks with optional due dates
- Mark tasks as completed
- View task status and overdue indicators
- Delete completed or unwanted tasks

### Goals Tab
- Set goals with target values
- Track current progress
- Update progress toward your goals
- Monitor goal completion percentage

### Notes Tab
- Create quick notes
- Edit existing notes
- Delete notes
- Full-text search support (coming soon)

### Settings
- Toggle between Light, Dark, and System (auto) theme
- Adjust daily spending alert threshold (in INR)
- Export/backup your data
- Clear all data with confirmation



## �🛠️ Technical Details

### Tech Stack
- **Vanilla JavaScript** - No frameworks or build tools required
- **CSS3** - Modern, responsive design
- **Browser APIs** - localStorage, localStorage quota monitoring
- **Chart.js** - Financial analytics visualizations
- **Lucide Icons** - Beautiful icon library

### File Structure
```
├── index.html          # Main HTML template
├── style.css           # All styles (light/dark mode)
├── app.js              # Core application logic
└── utils/
    ├── storage.js      # localStorage wrapper
    ├── format.js       # Data formatting utilities
    └── confetti.js     # Celebration effects
```

### Browser Compatibility
- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- All modern browsers with ES6 and localStorage support

## 💾 Data Management

### Backup Your Data
1. Go to Settings → Export Data
2. Save the JSON file to your computer
3. Keep it safe as a backup

### Restore Data
1. Go to Settings → Import Data
2. Select your backup JSON file
3. Confirm the restore operation

### Storage Limits
Browser localStorage typically allows:
- Chrome/Edge: ~10 MB
- Firefox: ~10 MB
- Safari: ~5 MB

For typical personal use, this should be more than sufficient.

## ⚠️ Important Notes

### Data Loss Risks
- **Clearing browser data** will delete all stored information
- **Browser cache clear** will remove your data
- **Switching browsers** won't transfer data (each browser has separate storage)
- Always maintain backups in Settings

### Browser Storage Security
- LocalStorage is readable by JavaScript on the same origin
- Avoid using on public/shared computers
- Use with HTTPS when self-hosting
- Consider device-level encryption for sensitive data

### Recommendations
- Regularly export backups to external storage
- Use on trusted, personal devices only
- Keep your browser and OS updated
- Be cautious when using on public WiFi without VPN

## 🤝 Contributing

Found a bug or have a feature request? Please open an issue or submit a pull request!

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

## 🔗 Resources

- [Chart.js Documentation](https://www.chartjs.org/)
- [Lucide Icons](https://lucide.dev/)
- [Web Storage API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API)
- [Privacy Best Practices](https://www.eff.org/deeplinks/2017/05/how-protect-your-web-privacy)


---

**Made with ❤️ for privacy-conscious users who want to manage their lives locally.**
