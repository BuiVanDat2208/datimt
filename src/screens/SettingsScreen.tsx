import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getServerUrl, mobileApi, setServerUrl } from '../api';
import { COLORS, commonStyles } from '../theme';
import type { AppSettings } from '../types';

export const SettingsScreen: React.FC<{ onUpdated: () => Promise<void> }> = ({ onUpdated }) => {
  const [serverUrl, setServerUrlState] = useState('');
  const [provider, setProvider] = useState<'gemini' | 'openai'>('gemini');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const [openaiKey, setOpenaiKey] = useState('');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState('https://api.openai.com/v1');
  const [openaiModel, setOpenaiModel] = useState('gpt-4o');
  const [autoEnhance, setAutoEnhance] = useState(true);
  const [autoSaveFolder, setAutoSaveFolder] = useState(false);
  const [extraPrompt, setExtraPrompt] = useState('');
  const [currentSettings, setCurrentSettings] = useState<AppSettings | null>(null);

  const loadSettings = async () => {
    const url = await getServerUrl();
    setServerUrlState(url);
    try {
      const s = await mobileApi.getSettings();
      setCurrentSettings(s);
      setProvider(s.ai_provider);
      setGeminiModel(s.gemini_model);
      setOpenaiBaseUrl(s.openai_base_url);
      setOpenaiModel(s.openai_model);
      setAutoEnhance(s.auto_enhance_image);
      setAutoSaveFolder(s.auto_save_folder);
      setExtraPrompt(s.ocr_extra_prompt);
    } catch {
      // ignore if server url not configured yet
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const testAndSaveServer = async () => {
    const saved = await setServerUrl(serverUrl);
    setServerUrlState(saved);
    try {
      const h = await mobileApi.health();
      Alert.alert('Kết nối thành công', `Server OK (AI: ${h.ai_provider})`);
      await loadSettings();
      await onUpdated();
    } catch (err) {
      Alert.alert('Không kết nối được Server', (err as Error).message);
    }
  };

  const saveAI = async () => {
    try {
      await mobileApi.updateSettings({
        ai_provider: provider,
        gemini_api_key: geminiKey.trim() || undefined,
        gemini_model: geminiModel.trim(),
        openai_api_key: openaiKey.trim() || undefined,
        openai_base_url: openaiBaseUrl.trim(),
        openai_model: openaiModel.trim(),
        auto_enhance_image: autoEnhance,
        auto_save_folder: autoSaveFolder,
        ocr_extra_prompt: extraPrompt,
      });
      setGeminiKey('');
      setOpenaiKey('');
      await loadSettings();
      await onUpdated();
      Alert.alert('Đã lưu', 'Đã lưu cấu hình AI đọc chữ viết tay!');
    } catch (err) {
      Alert.alert('Lỗi', (err as Error).message);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
      <View style={commonStyles.card}>
        <Text style={commonStyles.cardTitle}>Kết nối Server Backend Python</Text>
        <Text style={commonStyles.muted}>
          Nhập địa chỉ IP LAN của máy tính đang chạy backend (vd: http://192.168.1.15:8000)
        </Text>
        <TextInput
          style={[commonStyles.input, { marginTop: 8 }]}
          value={serverUrl}
          onChangeText={setServerUrlState}
          autoCapitalize="none"
          keyboardType="url"
        />
        <TouchableOpacity
          style={[commonStyles.btn, commonStyles.btnPrimary, { marginTop: 10 }]}
          onPress={testAndSaveServer}
        >
          <Ionicons name="wifi" size={16} color="#fff" />
          <Text style={commonStyles.btnTextLight}>Lưu & Kiểm tra kết nối</Text>
        </TouchableOpacity>
      </View>

      <View style={commonStyles.card}>
        <Text style={commonStyles.cardTitle}>Cấu hình AI đọc chữ viết tay xấu</Text>
        <View style={[commonStyles.row, { marginTop: 6, marginBottom: 8 }]}>
          <TouchableOpacity
            style={[
              commonStyles.btn,
              provider === 'gemini' ? commonStyles.btnPrimary : commonStyles.btnSecondary,
              { flex: 1, minHeight: 38 },
            ]}
            onPress={() => setProvider('gemini')}
          >
            <Text style={provider === 'gemini' ? commonStyles.btnTextLight : commonStyles.btnTextDark}>
              Gemini Vision
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              commonStyles.btn,
              provider === 'openai' ? commonStyles.btnPrimary : commonStyles.btnSecondary,
              { flex: 1, minHeight: 38 },
            ]}
            onPress={() => setProvider('openai')}
          >
            <Text style={provider === 'openai' ? commonStyles.btnTextLight : commonStyles.btnTextDark}>
              OpenAI GPT-4o
            </Text>
          </TouchableOpacity>
        </View>

        {provider === 'gemini' ? (
          <>
            <Text style={commonStyles.label}>
              Gemini API Key {currentSettings?.has_gemini_key ? `(${currentSettings.gemini_key_masked})` : ''}
            </Text>
            <TextInput
              style={commonStyles.input}
              secureTextEntry
              placeholder="AIza..."
              value={geminiKey}
              onChangeText={setGeminiKey}
            />
            <Text style={commonStyles.label}>Model Gemini</Text>
            <TextInput style={commonStyles.input} value={geminiModel} onChangeText={setGeminiModel} />
          </>
        ) : (
          <>
            <Text style={commonStyles.label}>
              OpenAI API Key {currentSettings?.has_openai_key ? `(${currentSettings.openai_key_masked})` : ''}
            </Text>
            <TextInput
              style={commonStyles.input}
              secureTextEntry
              placeholder="sk-..."
              value={openaiKey}
              onChangeText={setOpenaiKey}
            />
            <Text style={commonStyles.label}>Model OpenAI</Text>
            <TextInput style={commonStyles.input} value={openaiModel} onChangeText={setOpenaiModel} />
            <Text style={commonStyles.label}>Base URL</Text>
            <TextInput style={commonStyles.input} value={openaiBaseUrl} onChangeText={setOpenaiBaseUrl} />
          </>
        )}

        <View style={[commonStyles.rowBetween, { marginTop: 12 }]}>
          <Text style={{ fontSize: 13, fontWeight: '600', flex: 1 }}>Tăng nét chữ viết tay mờ / xấu</Text>
          <Switch value={autoEnhance} onValueChange={setAutoEnhance} />
        </View>

        <View style={[commonStyles.rowBetween, { marginTop: 12 }]}>
          <Text style={{ fontSize: 13, fontWeight: '600', flex: 1 }}>Tự động lưu khi chụp trong Thư mục</Text>
          <Switch value={autoSaveFolder} onValueChange={setAutoSaveFolder} />
        </View>

        <Text style={commonStyles.label}>Gợi ý từ vựng / mã hàng riêng</Text>
        <TextInput
          style={[commonStyles.input, { minHeight: 70 }]}
          multiline
          value={extraPrompt}
          onChangeText={setExtraPrompt}
          placeholder="VD: Chú ý mã hàng TH-12, tên nhân viên..."
        />

        <TouchableOpacity
          style={[commonStyles.btn, commonStyles.btnExcel, { marginTop: 12 }]}
          onPress={saveAI}
        >
          <Text style={commonStyles.btnTextLight}>Lưu cấu hình AI</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};
