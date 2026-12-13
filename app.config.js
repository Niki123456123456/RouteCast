module.exports = {
  expo: {
    name: 'RouteCast',
    slug: 'routecast',
    version: '1.0.0',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    ios: { bundleIdentifier: 'app.routecast.mobile' },
    android: { package: 'app.routecast.mobile' },
    web: { bundler: 'metro', name: 'RouteCast', shortName: 'RouteCast', lang: 'de', favicon: './assets/favicon.png' },
    experiments: { baseUrl: process.env.ROUTECAST_BASE_URL || '' },
  },
};
