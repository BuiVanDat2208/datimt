import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { downloadAndShareExcel, mobileApi } from '../api';
import { WorkbookPreviewView } from '../components/WorkbookPreviewView';
import { COLORS, commonStyles } from '../theme';
import type { QuickReportData, WorkbookPreview } from '../types';

interface Props {
  defaultEnhance: boolean;
  onGoSettings: () => void;
}

export const QuickScanScreen: React.FC<Props> = ({ defaultEnhance, onGoSettings }) => {
  const [imageUri, setImageUri] = useState<string>('');
  const [enhance, setEnhance] = useState<boolean>(defaultEnhance);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [scanId, setScanId] = useState<string>('');
  const [report, setReport] = useState<QuickReportData | null>(null);
  const [preview, setPreview] = useState<WorkbookPreview | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string>('');
  const [error, setError] = useState<string>('');

  const pickImage = async (fromCamera: boolean) => {
    setError('');
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền Camera trong Cài đặt iPhone.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.92,
      });
      if (!res.canceled && res.assets[0]) {
        setImageUri(res.assets[0].uri);
      }
    } else {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.92,
      });
      if (!res.canceled && res.assets[0]) {
        setImageUri(res.assets[0].uri);
      }
    }
  };

  const runScan = async (demoMode: boolean) => {
    if (!demoMode && !imageUri) return;
    setLoading(true);
    setError('');
    try {
      const uriToSend = imageUri || 'https://dummy/demo.jpg';
      const res = await mobileApi.quickScan(uriToSend, enhance, demoMode);
      setScanId(res.scan_id);
      setReport(res.extracted_report);
      setPreview(res.preview);
      setDownloadUrl(res.download_url);
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      if (msg.includes('API Key')) {
        Alert.alert('Chưa có API Key', msg, [
          { text: 'Đóng', style: 'cancel' },
          { text: 'Mở Cài đặt', onPress: onGoSettings },
        ]);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRebuild = async () => {
    if (!scanId || !report) return;
    setSaving(true);
    try {
      const res = await mobileApi.rebuildQuickScan(scanId, report);
      setPreview(res.preview);
      setDownloadUrl(res.download_url);
      Alert.alert('Thành công', 'Đã cập nhật & căn chỉnh lại file Excel!');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    if (!downloadUrl) return;
    try {
      await downloadAndShareExcel(downloadUrl, report?.title || 'Bao_cao_scan');
    } catch (err) {
      Alert.alert('Lỗi xuất Excel', (err as Error).message);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
      <View style={commonStyles.bannerInfo}>
        <Text style={{ color: COLORS.primary, fontSize: 13, lineHeight: 19 }}>
          <Text style={{ fontWeight: '700' }}>Chụp bình thường: </Text>
          Scan tài liệu hoặc chữ viết tay xấu, AI tự nhận diện đúng cấu trúc báo cáo trong ảnh và xuất ngay file Excel đã căn chỉnh.
        </Text>
      </View>

      <View style={commonStyles.card}>
        <Text style={commonStyles.cardTitle}>Chụp hoặc chọn ảnh báo cáo</Text>
        <View style={[commonStyles.row, { marginTop: 8 }]}>
          <TouchableOpacity
            style={[commonStyles.btn, commonStyles.btnPrimary, { flex: 1 }]}
            onPress={() => pickImage(true)}
            disabled={loading}
          >
            <Ionicons name="camera" size={18} color="#fff" />
            <Text style={commonStyles.btnTextLight}>Chụp Camera</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[commonStyles.btn, commonStyles.btnSecondary, { flex: 1 }]}
            onPress={() => pickImage(false)}
            disabled={loading}
          >
            <Ionicons name="images" size={18} color={COLORS.text} />
            <Text style={commonStyles.btnTextDark}>Thư viện</Text>
          </TouchableOpacity>
        </View>

        <View style={[commonStyles.rowBetween, { marginTop: 12 }]}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: COLORS.text }}>
            Tăng nét chữ viết tay xấu / mờ
          </Text>
          <Switch value={enhance} onValueChange={setEnhance} />
        </View>

        {imageUri ? (
          <View style={{ marginTop: 12 }}>
            <Image
              source={{ uri: imageUri }}
              style={{ width: '100%', height: 220, borderRadius: 12, backgroundColor: '#0F172A' }}
              resizeMode="contain"
            />
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnExcel, { marginTop: 10 }]}
              onPress={() => runScan(false)}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Ionicons name="sparkles" size={18} color="#fff" />
              )}
              <Text style={commonStyles.btnTextLight}>
                {loading ? 'AI đang đọc & tạo Excel...' : 'Quét & Tạo Báo Cáo Excel'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={[commonStyles.btn, commonStyles.btnAmber, { marginTop: 10 }]}
            onPress={() => runScan(true)}
            disabled={loading}
          >
            <Ionicons name="flash" size={16} color={COLORS.amber} />
            <Text style={{ color: COLORS.amber, fontWeight: '700', fontSize: 13 }}>
              Chạy thử Demo mẫu (không cần ảnh/key)
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {error ? (
        <View style={commonStyles.bannerError}>
          <Text style={{ color: COLORS.danger, fontSize: 13 }}>{error}</Text>
        </View>
      ) : null}

      {report && (
        <View style={commonStyles.card}>
          <View style={commonStyles.rowBetween}>
            <Text style={commonStyles.cardTitle}>Kiểm tra & Chỉnh sửa</Text>
            <TouchableOpacity style={[commonStyles.btn, commonStyles.btnExcel, { minHeight: 36 }]} onPress={handleShare}>
              <Ionicons name="share-outline" size={16} color="#fff" />
              <Text style={commonStyles.btnTextLight}>Chia sẻ .xlsx</Text>
            </TouchableOpacity>
          </View>

          {(report.uncertain_fields?.length ?? 0) > 0 && (
            <View style={[commonStyles.bannerWarn, { marginTop: 8 }]}>
              <Text style={{ color: COLORS.amber, fontWeight: '700', fontSize: 13, marginBottom: 4 }}>
                Chỗ chữ viết tay cần kiểm tra ({report.uncertain_fields!.length}):
              </Text>
              {report.uncertain_fields!.map((u, i) => (
                <Text key={i} style={{ color: '#92400E', fontSize: 12 }}>
                  • {u.field}: "{u.value}" ({u.reason})
                </Text>
              ))}
            </View>
          )}

          <Text style={commonStyles.label}>Tiêu đề báo cáo</Text>
          <TextInput
            style={commonStyles.input}
            value={report.title}
            onChangeText={(t) => setReport({ ...report, title: t })}
          />

          {(report.metadata || []).map((m, idx) => (
            <View key={idx}>
              <Text style={commonStyles.label}>{m.label}</Text>
              <TextInput
                style={commonStyles.input}
                value={m.value}
                onChangeText={(v) => {
                  const next = [...report.metadata];
                  next[idx] = { ...next[idx], value: v };
                  setReport({ ...report, metadata: next });
                }}
              />
            </View>
          ))}

          {(report.tables || []).map((tbl, tIdx) => (
            <View key={tIdx} style={{ marginTop: 12 }}>
              <Text style={[commonStyles.label, { color: COLORS.primary }]}>
                {tbl.title || `Bảng dữ liệu ${tIdx + 1}`}
              </Text>
              {tbl.rows.map((row, rIdx) => (
                <View
                  key={rIdx}
                  style={{
                    backgroundColor: COLORS.surfaceAlt,
                    borderRadius: 10,
                    padding: 10,
                    marginBottom: 8,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                  }}
                >
                  <Text style={{ fontWeight: '700', fontSize: 12, color: COLORS.primary, marginBottom: 4 }}>
                    Dòng {rIdx + 1}
                  </Text>
                  {tbl.headers.map((hdr, cIdx) => (
                    <View key={cIdx} style={{ marginBottom: 6 }}>
                      <Text style={{ fontSize: 11, color: COLORS.muted }}>{hdr}</Text>
                      <TextInput
                        style={[commonStyles.input, { paddingVertical: 6, fontSize: 14 }]}
                        value={String(row[cIdx] ?? '')}
                        onChangeText={(val) => {
                          const nextTables = [...report.tables];
                          const nextRows = nextTables[tIdx].rows.map((r, ri) =>
                            ri === rIdx ? r.map((cell, ci) => (ci === cIdx ? val : cell)) : r
                          );
                          nextTables[tIdx] = { ...nextTables[tIdx], rows: nextRows };
                          setReport({ ...report, tables: nextTables });
                        }}
                      />
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ))}

          <View style={[commonStyles.row, { marginTop: 10 }]}>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnPrimary, { flex: 1 }]}
              onPress={handleRebuild}
              disabled={saving}
            >
              <Text style={commonStyles.btnTextLight}>{saving ? 'Đang cập nhật...' : 'Cập nhật Excel'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnExcel, { flex: 1 }]}
              onPress={handleShare}
            >
              <Ionicons name="share-outline" size={16} color="#fff" />
              <Text style={commonStyles.btnTextLight}>Xuất .xlsx</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {preview && (
        <View style={commonStyles.card}>
          <Text style={commonStyles.cardTitle}>Xem trước Excel đã căn chỉnh</Text>
          <WorkbookPreviewView preview={preview} />
        </View>
      )}
    </ScrollView>
  );
};
