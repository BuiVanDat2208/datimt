import React, { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi } from './src/api';
import { FoldersScreen } from './src/screens/FoldersScreen';
import { QuickScanScreen } from './src/screens/QuickScanScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TemplatesScreen } from './src/screens/TemplatesScreen';
import { COLORS } from './src/theme';
import type { AppSettings } from './src/types';

type TabKey = 'quick' | 'folders' | 'templates' | 'settings';

export default function App() {
  const [tab, setTab] = useState<TabKey>('quick');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [hasKey, setHasKey] = useState(false);

  const loadMeta = async () => {
    try {
      const [h, s] = await Promise.all([mobileApi.health(), mobileApi.getSettings()]);
      setHasKey(h.has_active_key);
      setSettings(s);
    } catch {
      // ignore if server not reachable yet
    }
  };

  useEffect(() => {
    loadMeta();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={styles.logo}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>IMT</Text>
          </View>
          <View>
            <Text style={styles.title}>DatIMT</Text>
            <Text style={styles.subtitle}>Scan chữ xấu → Excel căn chỉnh</Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => setTab('settings')}
          style={[styles.pill, { backgroundColor: hasKey ? COLORS.excelLight : COLORS.amberLight }]}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: hasKey ? COLORS.excel : COLORS.amber }}>
            {hasKey ? (settings?.ai_provider === 'openai' ? 'GPT-4o' : 'Gemini') : 'Cài đặt API'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={{ flex: 1 }}>
        {tab === 'quick' && (
          <QuickScanScreen
            defaultEnhance={settings?.auto_enhance_image ?? true}
            onGoSettings={() => setTab('settings')}
          />
        )}
        {tab === 'folders' && (
          <FoldersScreen
            defaultEnhance={settings?.auto_enhance_image ?? true}
            defaultAutoSaveFolder={settings?.auto_save_folder ?? false}
            onGoSettings={() => setTab('settings')}
          />
        )}
        {tab === 'templates' && (
          <TemplatesScreen defaultEnhance={settings?.auto_enhance_image ?? true} />
        )}
        {tab === 'settings' && <SettingsScreen onUpdated={loadMeta} />}
      </View>

      <View style={styles.tabBar}>
        {(
          [
            ['quick', 'camera', 'Quét nhanh'],
            ['folders', 'folder-open', 'Thư mục'],
            ['templates', 'document-text', 'Mẫu Excel'],
            ['settings', 'settings', 'Cài đặt'],
          ] as [TabKey, keyof typeof Ionicons.glyphMap, string][]
        ).map(([k, icon, label]) => {
          const active = tab === k;
          return (
            <TouchableOpacity key={k} style={styles.tabItem} onPress={() => setTab(k)}>
              <Ionicons name={icon} size={22} color={active ? COLORS.primary : COLORS.muted} />
              <Text style={[styles.tabLabel, active && { color: COLORS.primary, fontWeight: '700' }]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 11,
    color: COLORS.muted,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 11,
    color: COLORS.muted,
  },
});
