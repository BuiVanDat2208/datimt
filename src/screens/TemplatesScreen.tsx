import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { downloadAndShareExcel, mobileApi } from '../api';
import { WorkbookPreviewView } from '../components/WorkbookPreviewView';
import { COLORS, commonStyles } from '../theme';
import type { ExcelTemplate, WorkbookPreview } from '../types';

export const TemplatesScreen: React.FC<{ defaultEnhance: boolean }> = ({ defaultEnhance }) => {
  const [templates, setTemplates] = useState<ExcelTemplate[]>([]);
  const [name, setName] = useState('');
  const [previewData, setPreviewData] = useState<{ name: string; pv: WorkbookPreview } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setTemplates(await mobileApi.listTemplates());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const uploadFromFiles = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets[0]) return;
    setBusy(true);
    try {
      await mobileApi.uploadTemplate(
        res.assets[0].uri,
        res.assets[0].name,
        name.trim() || res.assets[0].name.replace(/\.xlsx$/i, ''),
        'duplicate_sheet'
      );
      setName('');
      await load();
      Alert.alert('Thành công', 'Đã tải mẫu Excel lên thư viện!');
    } catch (err) {
      Alert.alert('Lỗi', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const snapBlankForm = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.92 });
    if (res.canceled || !res.assets[0]) return;
    setBusy(true);
    try {
      await mobileApi.createTemplateFromImage(res.assets[0].uri, name.trim(), defaultEnhance);
      setName('');
      await load();
      Alert.alert('Thành công', 'Đã chuyển ảnh biểu mẫu thành Form Excel!');
    } catch (err) {
      Alert.alert('Lỗi', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
      <View style={commonStyles.card}>
        <Text style={commonStyles.cardTitle}>Thêm Form Excel mới</Text>
        <TextInput
          style={commonStyles.input}
          placeholder="Tên mẫu báo cáo (tùy chọn)"
          value={name}
          onChangeText={setName}
        />
        <View style={[commonStyles.row, { marginTop: 10 }]}>
          <TouchableOpacity
            style={[commonStyles.btn, commonStyles.btnPrimary, { flex: 1 }]}
            onPress={uploadFromFiles}
            disabled={busy}
          >
            <Ionicons name="cloud-upload" size={16} color="#fff" />
            <Text style={commonStyles.btnTextLight}>Tải .xlsx</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[commonStyles.btn, commonStyles.btnSecondary, { flex: 1 }]}
            onPress={snapBlankForm}
            disabled={busy}
          >
            <Ionicons name="camera" size={16} color={COLORS.text} />
            <Text style={commonStyles.btnTextDark}>Chụp tạo mẫu</Text>
          </TouchableOpacity>
        </View>
      </View>

      {previewData && (
        <View style={commonStyles.card}>
          <View style={commonStyles.rowBetween}>
            <Text style={commonStyles.cardTitle}>{previewData.name}</Text>
            <TouchableOpacity onPress={() => setPreviewData(null)}>
              <Text style={{ color: COLORS.primary, fontWeight: '700' }}>Đóng</Text>
            </TouchableOpacity>
          </View>
          <WorkbookPreviewView preview={previewData.pv} />
        </View>
      )}

      {templates.map((t) => (
        <View key={t.id} style={commonStyles.card}>
          <Text style={commonStyles.cardTitle}>{t.name}</Text>
          <Text style={commonStyles.muted}>{t.description}</Text>
          <View style={[commonStyles.row, { marginTop: 10 }]}>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnSecondary, { minHeight: 36 }]}
              onPress={async () => {
                const pv = await mobileApi.previewTemplate(t.id);
                setPreviewData({ name: t.name, pv });
              }}
            >
              <Ionicons name="eye" size={15} color={COLORS.text} />
              <Text style={commonStyles.btnTextDark}>Xem trước</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnExcel, { minHeight: 36 }]}
              onPress={() => downloadAndShareExcel(`/api/templates/${t.id}/download`, t.name)}
            >
              <Ionicons name="share-outline" size={15} color="#fff" />
              <Text style={commonStyles.btnTextLight}>Tải / Gửi</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </ScrollView>
  );
};
