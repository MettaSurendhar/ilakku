/**
 * ILAKKU (இலக்கு) - SITE CONTENT
 * ---------------------------------------------------------------
 * Every word, link and screenshot choice on the site lives here.
 * index.html, style.css and script.js shouldn't need to change for
 * routine updates: edit this file only.
 *
 * ICONS: an id from the <symbol> set at the top of index.html.
 * SCREENSHOTS: files in assets/shots/.
 * VERSION + APK: read live from the server's /release.json (the latest
 * release published on the owner page). The fallbacks below are used only
 * if the server can't be reached; update them when you build a new APK.
 * ---------------------------------------------------------------
 */

window.ILAKKU_DATA = {
	meta: {
		server: 'https://ilakku-server.onrender.com',
		apkFallback: 'https://expo.dev/artifacts/eas/A6twtQJMNzlYv8agyHM0IEj-pcBKoBwujYq197-t37M.apk',
		versionFallback: '1.6',
		minAndroid: 'Android 7+',
	},

	nav: [
		{ id: 'how', label: 'How it works' },
		{ id: 'features', label: 'Features' },
		{ id: 'themes', label: 'Themes' },
		{ id: 'privacy', label: 'Privacy' },
		{ id: 'faq', label: 'FAQ' },
	],

	hero: {
		chip: 'இலக்கு means target',
		headline: ['Your exam.', 'Your [target].'],
		lede: 'A free study app for TNPSC, UPSC and bank exams. Practise the real exam pattern, by touch or by voice, and see exactly what you know. Everything stays on your phone.',
		ctaPrimary: 'Download for Android',
		ctaSecondary: 'Watch the demo',
		trust: [
			{ icon: 'lock', text: 'No account' },
			{ icon: 'shield', text: 'No ads' },
			{ icon: 'wifiOff', text: 'Works offline' },
			{ icon: 'globe', text: 'தமிழ் & English', ta: true },
		],
		screens: ['practise', 'quiz', 'result', 'progress'],
		back: ['theme-magil-light', 'theme-muthal-light'],
		stickers: [
			{ icon: 'check', text: '5 right in a row', tone: 'green' },
			{ icon: 'award', text: 'Level 3 · 334 XP', tone: 'gold' },
			{ icon: 'target', text: 'Above the cut-off', tone: 'rose' },
		],
	},

	exams: ['TNPSC Group 1', 'TNPSC Group 2 / 2A', 'TNPSC Group 3', 'TNPSC Group 4', 'UPSC Civil Services', 'IBPS PO', 'IBPS Clerk', 'SBI PO', 'SBI Clerk', 'Your own exam'],

	how: {
		eyebrow: 'How it works',
		heading: 'Three steps, every day',
		intro: 'Ilakku is built around one idea: practise the way the real exam will test you, then spend your next hour where it matters.',
		steps: [
			{ title: 'Pick your exam', text: 'Choose TNPSC, UPSC or a bank exam. Its real pattern comes set up: subjects, marks, negative marking and time.', chips: ['9 exams', 'Or set your own'], screens: ['exam-list', 'pattern'] },
			{ title: 'Practise your way', text: 'A 5-minute quiz on the bus, a past paper, or a full 3-hour mock on Sunday. Tap your answers, or say them.', chips: ['Quick quiz', 'Past papers', 'Full mock', 'Voice'], screens: ['practise', 'quiz'] },
			{ title: 'Fix what you missed', text: 'See your score against the cut-off, practise only the questions you got wrong, and watch each subject improve.', chips: ['Mistakes again', 'By subject', 'Last 7 days'], screens: ['result', 'progress'] },
		],
	},

	features: {
		eyebrow: 'Inside the app',
		heading: 'Everything you need, nothing you don’t',
		intro: 'Six things Ilakku does that a PDF of old papers never will.',
		cards: [
			{ icon: 'mic', title: 'Answer by voice', text: 'It reads each question aloud. Say “option B”, “next” or “mark for review”.', chips: ['Reads aloud', 'Hands-free quiz', 'Dictation'], shot: 'quiz', tone: 'gold' },
			{ icon: 'book', title: 'Your own library', text: 'Import papers, answer keys and books in Tamil or English. Papers become tests.', chips: ['PDF, scans, photos', 'Answer keys', 'Search'], shot: 'library', tone: 'rose' },
			{ icon: 'sparkle', title: 'AI that explains', text: 'Explanations that point to pages in your own books, and quizzes made from any page.', chips: ['Explanations', 'Quizzes from pages', 'Answers marked'], shot: 'questions', tone: 'violet' },
			{ icon: 'chart', title: 'Progress you can see', text: 'Accuracy by subject, weakest first, so you know where the next hour goes.', chips: ['By subject', 'Weak spots', 'Every test'], shot: 'progress', tone: 'green' },
			{ icon: 'flame', title: 'Goals, streaks, badges', text: 'A daily goal, a streak to keep, and 44 badges to collect along the way.', chips: ['Daily goal', 'Streaks', '44 badges'], shot: 'badges', tone: 'coral' },
			{ icon: 'refresh', title: 'Updates in one tap', text: 'See what’s new and update inside the app. No store, no reinstall.', chips: ['What’s new', 'Offline', 'Backup'], shot: 'update', tone: 'blue' },
		],
	},

	themes: {
		eyebrow: 'Make it yours',
		heading: 'Study in your mood',
		intro: 'Four themes, each with its own colours, font and way of cheering you on. Switch any time in Settings.',
		list: [
			{ id: 'iyal', name: 'Iyal', ta: 'இயல்', mood: 'Feeling calm?', why: 'Soft colours and a quiet layout, for long, focused study.', font: 'atkinson' },
			{ id: 'seyal', name: 'Seyal', ta: 'செயல்', mood: 'Need a push?', why: 'Levels, XP and daily quests turn practice into a game.', font: 'baloo' },
			{ id: 'magil', name: 'Magil', ta: 'மகிழ்', mood: 'Want it fun?', why: 'Bright colours, stickers and Kuri, your study buddy.', font: 'fredoka' },
			{ id: 'muthal', name: 'Muthal', ta: 'முதல்', mood: 'Chasing the top rank?', why: 'Scores, speed, records and the cut-off. Nothing else.', font: 'fraunces' },
		],
	},

	demo: {
		eyebrow: 'See it move',
		heading: 'A quick tour',
		intro: 'Six features, a theme for every mood, and what stays private.',
		points: ['Set up in under a minute', 'Practise by touch or by voice', 'Your study stays on your phone'],
		video: 'assets/demo.mp4',
		poster: 'assets/demo-poster.webp',
	},

	privacy: {
		eyebrow: 'Privacy',
		heading: 'Your study stays on your phone',
		intro: 'No account to create, nothing to sync. The app only talks to a server when you ask it to do something it can’t do alone.',
		flow: [
			{ icon: 'phone', title: 'On your phone', text: 'Exams, answers, tests and progress. Kept here, always.', tone: 'ok' },
			{ icon: 'server', title: 'Only when you ask', text: 'Imports, AI and voice go to the server and Groq to be read. Files and recordings aren’t kept.', tone: 'ask' },
			{ icon: 'eyeOff', title: 'Never', text: 'No account, no ads, no name, no contacts, no location.', tone: 'no' },
		],
		points: [
			{ icon: 'eyeOff', title: 'Only anonymous usage', text: 'Which features are used, with a random id. Never your name, answers or questions; records are deleted after a year.' },
			{ icon: 'scale', title: 'A fair share for everyone', text: 'The free AI is shared, so each phone gets a daily number of AI answers, voice answers and imports.' },
			{ icon: 'save', title: 'Your backup, your file', text: 'Save a backup file and restore it on a new phone. It never goes anywhere by itself.' },
		],
	},

	download: {
		eyebrow: 'Get Ilakku',
		heading: 'Download for Android',
		intro: 'Free for every aspirant. It isn’t on the Play Store yet, so you install it from here, and it updates itself from inside the app.',
		qr: 'Scan with your phone',
		badges: ['Play Store: coming later', 'iPhone: not yet'],
		steps: [
			{ title: 'Download', text: 'Tap the button. If Chrome says the file might be harmful, tap Download anyway.' },
			{ title: 'Open it', text: 'Tap the finished download, or find ilakku.apk in Files › Downloads.' },
			{ title: 'Allow it once', text: 'Android asks to allow installs from Chrome or Files. Tap Settings, switch on Allow from this source, go back.' },
			{ title: 'Install', text: 'If Play Protect says “App not recognised”, tap More details › Install anyway.' },
		],
		phones: [
			['Samsung', 'Settings › Apps › Special access › Install unknown apps'],
			['Xiaomi, Redmi, POCO', 'Settings › Privacy protection › Special permissions › Install unknown apps'],
			['Vivo, iQOO', 'Settings › Security › Install unknown apps'],
			['Oppo, Realme, OnePlus', 'Settings › Privacy › Special app access › Install unknown apps'],
			['Pixel, Motorola, Nokia', 'Settings › Apps › Special app access › Install unknown apps'],
		],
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
		eyebrow: 'Made by',
		name: 'Metta Surendhar',
		text: 'I designed and built Ilakku end to end. Missing an exam, found a bug, or want to help? I’d love to hear from you.',
		photo: 'assets/creator.webp',
		initials: 'MS',
		links: [
			{ label: 'Portfolio', url: 'https://mettasurendhar.github.io/', icon: 'globe' },
			{ label: 'LinkedIn', url: 'https://www.linkedin.com/in/metta-surendhar/', icon: 'linkedin' },
			{ label: 'GitHub', url: 'https://github.com/MettaSurendhar', icon: 'github' },
			{ label: 'Medium', url: 'https://medium.com/@mettasurendhar', icon: 'medium' },
		],
	},

	footer: {
		line: 'Your exam. Your target.',
		note: 'Exam patterns follow the official notifications; check the latest one before your exam. TNPSC, UPSC, IBPS and SBI are not connected with this app.',
		links: [
			{ label: 'Download', url: '#download' },
			{ label: 'How it works', url: '#how' },
			{ label: 'Privacy', url: '#privacy' },
			{ label: 'FAQ', url: '#faq' },
		],
	},
};
