// Deep links: kora://match/123 and kora://pitch/45 (also https://<web app>/match/123 on web).
// Shared from the game screen and push notifications. Logged-out users land on Login.
const WEB_ORIGIN = typeof window !== 'undefined' && window.location ? window.location.origin : null;

export const linking = {
    prefixes: ['kora://', ...(WEB_ORIGIN ? [WEB_ORIGIN] : [])],
    config: {
        screens: {
            Main: {
                screens: {
                    Matches: {
                        initialRouteName: 'MatchesList',
                        screens: {
                            MatchesList: 'games',
                            MatchDetails: 'match/:id',
                            MatchChat: 'match/:matchId/chat',
                        },
                    },
                    Pitches: {
                        initialRouteName: 'PitchesList',
                        screens: {
                            PitchesList: 'pitches',
                            PitchDetails: 'pitch/:id',
                        },
                    },
                    ProfileTab: { screens: { Profile: 'profile' } },
                },
            },
            Auth: { screens: { Login: 'login', Register: 'register' } },
        },
    },
};
