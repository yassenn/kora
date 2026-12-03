import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { AuthProvider } from './src/context/AuthContext';
import { FeedbackProvider } from './src/context/FeedbackContext';
import { I18nProvider } from './src/i18n';
import { colors, isDark } from './src/theme';
import { getConfig } from './src/services/api';
import { setFeeRule } from './src/utils/format';

function App() {
  // Pull the fee rule from the server so price previews always match what gets charged.
  useEffect(() => {
    getConfig()
      .then((res: any) => res?.data && setFeeRule(res.data.fee_rate, res.data.fee_min))
      .catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      <I18nProvider>
        <AuthProvider>
          <FeedbackProvider>
            <AppNavigator />
          </FeedbackProvider>
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

export default App;
