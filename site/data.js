/**
 * ILAKKU (இலக்கு) - SITE CONTENT
 * ---------------------------------------------------------------
 * Every word, link and screenshot choice on the site lives here.
 * index.html, style.css and script.js shouldn't need to change for
 * routine updates: edit this file only.
 *
 * ICONS: use an id from the <symbol> set at the top of index.html
 * (search for "ICON SYMBOLS").
 * SCREENSHOTS: files in assets/shots/, named in `screens` below.
 * VERSION + APK: read live from the Ilakku server's /release.json, so the
 * download button always points at the latest release published from the
 * owner page. `meta.apkFallback` is used only if the server can't be reached.
 * ---------------------------------------------------------------
 */

window.ILAKKU_DATA = {
	meta: {
		siteTitle: 'Ilakku (இலக்கு) · Exam practice for TNPSC, UPSC and bank exams',
		description:
			'A free Android app for TNPSC, UPSC and bank exams: practise by the real exam pattern, by touch or by voice, and see exactly what you know. No account, no ads.',
		server: 'https://ilakku-server.onrender.com',
		apkFallback: 'https://expo.dev/artifacts/eas/A6twtQJMNzlYv8agyHM0IEj-pcBKoBwujYq197-t37M.apk',
		versionFallback: '1.6',
		minAndroid: 'Android 7+',
		year: 2026,
	},

	nav: [
		{ id: 'overview', label: 'Overview' },
		{ id: 'why', label: 'Why Ilakku' },
		{ id: 'moods', label: 'Themes' },
		{ id: 'features', label: 'Features' },
		{ id: 'privacy', label: 'Privacy' },
		{ id: 'download', label: 'Download' },
	],

	hero: {
		tagline: 'இலக்கு means target',
		headline: 'Practise for the exam you’re actually taking.',
		lede: 'Ilakku sets up your exam’s real pattern, then lets you practise it by touch or by voice: quick quizzes on the bus, full mock tests on Sunday. It shows what you know, what you don’t, and keeps everything on your phone.',
		ctaPrimary: { label: 'Download for Android', sub: 'free · no account · no ads' },
		ctaSecondary: { label: 'Watch the demo', href: '#demo', icon: 'play' },
		screens: ['practise', 'quiz', 'result', 'progress', 'theme-magil-light'],
	},

	pillars: [
		{ value: '200', unit: 'real questions', label: 'The 2025 TNPSC Group 4 paper, built in with its final answer key.' },
		{ value: '9', unit: 'exams set up', label: 'TNPSC Group 1 to 4, UPSC, IBPS and SBI, each with its real pattern.' },
		{ value: '4', unit: 'themes', label: 'One for every mood, each in light and dark.' },
		{ value: '0', unit: 'accounts, ads or fees', label: 'Open the app and start. Nothing to sign up for.' },
	],

	// Short keys for screenshots, used by the "Why Ilakku" cards.
	screens: {
		pattern: { file: 'pattern.webp', label: 'Exam pattern' },
		examList: { file: 'exam-list.webp', label: 'Choose your exam' },
		practise: { file: 'practise.webp', label: 'Practise' },
		home: { file: 'home.webp', label: 'Home' },
		quiz: { file: 'quiz.webp', label: 'A question' },
		quizSeyal: { file: 'quiz-seyal.webp', label: 'A question, Seyal' },
		result: { file: 'result.webp', label: 'Result' },
		resultSeyal: { file: 'result-seyal.webp', label: 'Result, Seyal' },
		library: { file: 'library.webp', label: 'Add a file' },
		questions: { file: 'questions.webp', label: 'Question bank' },
		progress: { file: 'progress.webp', label: 'Progress' },
		progressMuthal: { file: 'progress-muthal.webp', label: 'Progress, Muthal' },
		badges: { file: 'badges.webp', label: 'Sticker book' },
		themes: { file: 'settings-themes.webp', label: 'Themes' },
		privacy: { file: 'privacy.webp', label: 'Privacy' },
		update: { file: 'update.webp', label: 'What’s new' },
		guide: { file: 'guide.webp', label: 'First-time guide' },
	},

	why: {
		eyebrow: 'Why Ilakku?',
		heading: 'How Ilakku differs from a PDF of old papers',
		intro: 'Most preparation is scrolling through question dumps and hoping. Ilakku was built around one idea: practise the way the real exam will test you.',
		rows: [
			{ icon: 'target', title: 'Exam pattern', typical: 'Random questions, any order', ilakku: 'Your exam’s real pattern: subjects, marks, negative marking and time', screens: ['examList', 'pattern'] },
			{ icon: 'timer', title: 'Practice', typical: 'One kind of quiz', ilakku: 'Quick quiz, mixed quiz, past papers and full 3-hour mocks, with a timer that pauses', screens: ['practise', 'quizSeyal'] },
			{ icon: 'mic', title: 'Voice', typical: 'Touch only', ilakku: 'Reads every question aloud; say “option B”, “next” or “mark for review”', screens: ['quiz'] },
			{ icon: 'refresh', title: 'Mistakes', typical: 'A score, then nothing', ilakku: 'Review every answer, then practise only the ones you missed', screens: ['result', 'resultSeyal'] },
			{ icon: 'book', title: 'Your material', typical: 'PDFs you scroll through', ilakku: 'Import papers, keys and books in Tamil or English; papers become tests', screens: ['library', 'questions'] },
			{ icon: 'chart', title: 'Progress', typical: 'A total score', ilakku: 'Accuracy by subject, weakest first, the last 7 days and every test', screens: ['progress', 'progressMuthal'] },
			{ icon: 'flame', title: 'Motivation', typical: 'None', ilakku: 'Daily goals, streaks and 44 badges to collect', screens: ['badges'] },
			{ icon: 'palette', title: 'Personal', typical: 'One fixed look', ilakku: 'Four themes for four moods, in light and dark', screens: ['themes'] },
			{ icon: 'shield', title: 'Privacy', typical: 'Accounts, ads, tracking', ilakku: 'No account, no ads; your study stays on your phone', screens: ['privacy'] },
			{ icon: 'sparkle', title: 'Updates', typical: 'Reinstall from a store', ilakku: 'See what’s new and update in one tap, inside the app', screens: ['update'] },
		],
	},

	moods: {
		eyebrow: 'Make it yours',
		heading: 'Study in your mood',
		intro: 'Each theme changes the colours, the font and how the app talks to you. Switch any time in Settings.',
		list: [
			{ id: 'iyal', name: 'Iyal', ta: 'இயல்', mood: 'Feeling calm?', why: 'Soft colours and a quiet layout, for long, focused study. The default.', shot: 'theme-iyal-light.webp', color: '#B0164F', swatch: ['#C23A66', '#2F7BC0', '#2E9A62', '#6E59C9'] },
			{ id: 'seyal', name: 'Seyal', ta: 'செயல்', mood: 'Need a push?', why: 'Levels, XP, streaks and daily quests turn practice into a game.', shot: 'theme-seyal-light.webp', color: '#5B45E0', swatch: ['#2F9BFF', '#FF5C8A', '#22B573', '#FF7A1A'] },
			{ id: 'magil', name: 'Magil', ta: 'மகிழ்', mood: 'Want it fun?', why: 'Bright colours, stickers and Kuri, your study buddy, cheering you on.', shot: 'theme-magil-light.webp', color: '#E0445E', swatch: ['#FF6B6B', '#12B5A5', '#4D9DFF', '#8E5CF7'] },
			{ id: 'muthal', name: 'Muthal', ta: 'முதல்', mood: 'Chasing the top rank?', why: 'Scores, speed, records and the cut-off. Nothing else.', shot: 'theme-muthal-light.webp', color: '#A57A16', swatch: ['#1E9A6E', '#B08A2E', '#4A74B8', '#C24A68'] },
		],
	},

	features: {
		eyebrow: 'Inside the app',
		heading: 'Everything you need to prepare, in one place',
		intro: 'Five parts, built to work together, so the hour you have goes into the right subject.',
		groups: [
			{
				icon: 'timer', title: 'Practice', blurb: 'From five minutes to the full three hours.', size: 'large', illustration: 'illus-paper',
				items: [
					{ icon: 'bolt', text: 'Quick quiz' }, { icon: 'shuffle', text: 'Mixed quiz' }, { icon: 'file', text: 'Past papers' },
					{ icon: 'timer', text: 'Full mock test' }, { icon: 'flag', text: 'Mark for review' }, { icon: 'bookmark', text: 'Saved questions' },
				],
			},
			{
				icon: 'mic', title: 'Voice', blurb: 'Practise with your eyes free.', size: 'small',
				items: [{ icon: 'volume', text: 'Reads aloud' }, { icon: 'mic', text: 'Spoken answers' }, { icon: 'headphones', text: 'Hands-free quiz' }, { icon: 'pencil', text: 'Dictation' }],
			},
			{
				icon: 'chart', title: 'Progress', blurb: 'Know where the next hour goes.', size: 'small',
				items: [{ icon: 'chart', text: 'By subject' }, { icon: 'target', text: 'Weak spots' }, { icon: 'calendar', text: 'Last 7 days' }, { icon: 'list', text: 'Every test' }],
			},
			{
				icon: 'book', title: 'Your library, with AI', blurb: 'Bring your own papers and books.', size: 'large', illustration: 'illus-import',
				items: [
					{ icon: 'upload', text: 'PDF, scans, Word, photos' }, { icon: 'globe', text: 'Tamil and English' }, { icon: 'key', text: 'Answer keys' },
					{ icon: 'sparkle', text: 'Explanations from your books' }, { icon: 'list', text: 'Quizzes from any page' }, { icon: 'pencil', text: 'Written answers marked' },
				],
			},
			{
				icon: 'flame', title: 'Motivation and more', blurb: 'Small wins that bring you back tomorrow.', size: 'wide',
				items: [
					{ icon: 'flame', text: 'Streaks' }, { icon: 'target', text: 'Daily goals' }, { icon: 'award', text: '44 badges' },
					{ icon: 'wifiOff', text: 'Works offline' }, { icon: 'save', text: 'Backup and restore' }, { icon: 'sparkle', text: 'In-app updates' },
				],
			},
		],
	},

	demo: {
		eyebrow: 'See it move',
		heading: 'The demo',
		intro: 'Six features, a theme for every mood, and what stays private, in a little over a minute.',
		points: ['Set up in under a minute', 'Practise by touch or by voice', 'Your study stays on your phone'],
		video: 'assets/demo.mp4',
		poster: 'assets/demo-poster.webp',
	},

	privacy: {
		eyebrow: 'Privacy',
		heading: 'Your study, on your phone',
		intro: 'No account to create, nothing to sync. The app only talks to a server when you ask it to do something it can’t do alone.',
		quote: 'Your exams, questions, answers, tests and progress are kept only on this phone.',
		quoteSource: 'Ilakku’s privacy note, in Settings › Privacy',
		diagram: {
			device: 'Your phone', deviceNote: 'Exams · answers · progress',
			blocked: 'No account, no ads', blockedNote: 'Nothing to sign in to',
			server: 'Ilakku server + Groq', serverNote: 'Only for imports, AI and voice. Files and recordings aren’t kept.',
		},
		points: [
			{ icon: 'lock', title: 'No account', detail: 'Nothing to sign up for. Open the app and start.' },
			{ icon: 'eyeOff', title: 'Anonymous usage, your choice', detail: 'Which features are used, with a random id. Never your name, answers or files. Switch it off in Settings; records are deleted after a year.' },
			{ icon: 'scale', title: 'A fair share for everyone', detail: 'The free AI is shared, so each phone gets a daily number of AI answers, voice answers and imports.' },
			{ icon: 'save', title: 'Your backup, your file', detail: 'Save a backup file and restore it on a new phone. It never goes anywhere by itself.' },
		],
	},

	download: {
		eyebrow: 'Get Ilakku',
		heading: 'Download Ilakku',
		intro: 'Free for every aspirant. It isn’t on the Play Store yet, so you install it straight from here, and it updates itself from inside the app.',
		steps: [
			{ title: 'Download', detail: 'Tap the button. If Chrome says the file might be harmful, tap Download anyway.' },
			{ title: 'Open it', detail: 'Tap the finished download, or find ilakku.apk in Files › Downloads.' },
			{ title: 'Allow this source once', detail: 'Android asks to allow installs from Chrome or Files. Tap Settings, switch on Allow from this source, and go back.' },
			{ title: 'Install and start', detail: 'If Play Protect says “App not recognised”, tap More details › Install anyway.' },
		],
		phones: [
			['Samsung', 'Settings › Apps › Special access › Install unknown apps'],
			['Xiaomi, Redmi, POCO', 'Settings › Privacy protection › Special permissions › Install unknown apps'],
			['Vivo, iQOO', 'Settings › Security › Install unknown apps'],
			['Oppo, Realme, OnePlus', 'Settings › Privacy › Special app access › Install unknown apps'],
			['Pixel, Motorola, Nokia', 'Settings › Apps › Special app access › Install unknown apps'],
		],
		badges: ['Play Store: coming later', 'iPhone: not yet'],
	},

	faq: [
		{ q: 'Is Ilakku really free?', a: 'Yes. No fees, no ads, no account. The AI features run on a free plan, so each phone gets a fair number of AI answers, voice answers and imports a day.' },
		{ q: 'Which exams does it support?', a: 'TNPSC Group 1, 2/2A, 3 and 4, UPSC Civil Services, IBPS PO and Clerk, and SBI PO and Clerk, each with its real pattern. For any other exam, choose Other exam and set your own.' },
		{ q: 'Does it work without internet?', a: 'Yes. Practice, mock tests, your library, progress and badges all work offline. Imports, AI explanations and voice answers need the internet.' },
		{ q: 'Does it work in Tamil?', a: 'You can import Tamil papers and books, choose Tamil or English questions, and take General Tamil in Group 4. The app’s menus are in English for now.' },
		{ q: 'Is it safe to allow “unknown apps”?', a: 'The setting only lets the app you choose (usually Chrome or Files) install APKs. Download Ilakku only from this page, and switch the setting off again afterwards if you like.' },
		{ q: 'How do I get updates?', a: 'When a version is out, the app shows what’s new with an Update button. You can also check in Settings › Check for updates. Skip a few, and you get the newest one directly.' },
		{ q: 'I’m changing phones. How do I keep my progress?', a: 'Settings › Save a backup on the old phone, then install Ilakku on the new one and tap Restore from a backup.' },
	],

	creator: {
		heading: 'Made by one person, for every aspirant',
		name: 'Metta Surendhar',
		tagline: 'I designed and built Ilakku end to end: product, engineering, the demo and this site. Missing an exam, found a bug, or want to help? I’d love to hear from you.',
		initials: 'MS',
		photo: 'assets/creator.webp',
		links: [
			{ label: 'Portfolio', url: 'https://mettasurendhar.github.io/', icon: 'globe' },
			{ label: 'LinkedIn', url: 'https://www.linkedin.com/in/metta-surendhar/', icon: 'linkedin' },
			{ label: 'GitHub', url: 'https://github.com/MettaSurendhar', icon: 'github' },
			{ label: 'Medium', url: 'https://medium.com/@mettasurendhar', icon: 'medium' },
		],
	},

	footer: {
		line1: 'Ilakku · இலக்கு. Your exam. Your target.',
		line2: 'Exam patterns follow the official notifications; check the latest one before your exam. TNPSC, UPSC, IBPS and SBI are not connected with this app.',
		links: [
			{ label: 'Download', url: '#download' },
			{ label: 'Privacy', url: '#privacy' },
			{ label: 'FAQ', url: '#faq' },
			{ label: 'Demo', url: '#demo' },
		],
	},
};
