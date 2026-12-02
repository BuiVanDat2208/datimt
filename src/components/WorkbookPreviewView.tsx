import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../theme';
import type { WorkbookPreview } from '../types';

interface Props {
  preview: WorkbookPreview;
  onSelectSheet?: (sheetName: string) => void;
}

export const WorkbookPreviewView: React.FC<Props> = ({ preview, onSelectSheet }) => {
  return (
    <View style={{ marginTop: 8 }}>
      {preview.sheets.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {preview.sheets.map((s) => {
              const active = s === preview.active_sheet;
              return (
                <TouchableOpacity
                  key={s}
                  onPress={() => onSelectSheet?.(s)}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{s}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      )}

      <ScrollView horizontal style={styles.tableBox}>
        <View>
          <View style={styles.headerRow}>
            <Text style={[styles.cell, styles.rowNumCell, styles.headerText]}>#</Text>
            {preview.col_headers.map((ch) => (
              <Text key={ch} style={[styles.cell, styles.headerCell, styles.headerText]}>
                {ch}
              </Text>
            ))}
          </View>
          <ScrollView style={{ maxHeight: 300 }} nestedScrollEnabled>
            {preview.rows.map((r, rIdx) => (
              <View key={rIdx} style={styles.dataRow}>
                <Text style={[styles.cell, styles.rowNumCell]}>{rIdx + 1}</Text>
                {preview.col_headers.map((_, cIdx) => (
                  <Text key={cIdx} style={styles.cell}>
                    {r[cIdx] ?? ''}
                  </Text>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </ScrollView>

      <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 6 }}>
        Hiển thị {preview.rows.length}/{preview.total_rows} dòng • {preview.col_headers.length}/{preview.total_cols} cột (đã căn chỉnh lề & độ cao ô)
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  tabPill: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tabPillActive: {
    backgroundColor: COLORS.excel,
    borderColor: COLORS.excel,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  tableBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  dataRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  cell: {
    width: 115,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRightWidth: 1,
    borderColor: '#E2E8F0',
    fontSize: 12,
    color: COLORS.text,
  },
  rowNumCell: {
    width: 40,
    backgroundColor: '#F8FAFC',
    textAlign: 'center',
    fontWeight: '600',
    color: COLORS.muted,
  },
  headerCell: {
    textAlign: 'center',
  },
  headerText: {
    fontWeight: '700',
    color: COLORS.muted,
  },
});
