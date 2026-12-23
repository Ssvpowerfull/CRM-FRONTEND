import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { colors } from '../../theme/colors';
import ScreenShell, { PageSection } from '../../ui/ScreenShell';
import { EmptyState } from '../../ui/Kit';
import { WebButton } from '../../ui/WebPrimitives';
import { apiService } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { getRoleFlags } from '../../utils/roles';

type SheetFormat = { name: string; columns: string[] };
type SeparateOption = { key: string; title: string; filename: string; note: string; sheets: SheetFormat[] };

export default function SettingsUploadScreen() {
  const { user } = useAuth();
  const { isSuperAdmin } = getRoleFlags(user);
  const [financialYearSaved, setFinancialYearSaved] = useState(false);
  const [sheets, setSheets] = useState<SheetFormat[]>([]);
  const [separate, setSeparate] = useState<SeparateOption[]>([]);
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState('');

  useEffect(() => {
    if (!isSuperAdmin) return;
    apiService
      .get('/bulk-upload/format')
      .then((data: { financialYearSaved?: boolean; sheets?: SheetFormat[]; separate?: SeparateOption[] }) => {
        setFinancialYearSaved(!!data?.financialYearSaved);
        setSheets(data?.sheets || []);
        setSeparate(data?.separate || []);
      })
      .catch((error: { message?: string }) => setMessage(error?.message || 'Failed to load format'));
  }, [isSuperAdmin]);

  const upload = async (option?: SeparateOption) => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    const body = new FormData();
    body.append('file', {
      uri: asset.uri,
      name: asset.name || option?.filename || 'COMPANY_BULK_UPLOAD.xlsx',
      type: asset.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    } as unknown as Blob);
    if (option) body.append('option', option.key);
    setUploading(option?.key || 'company');
    try {
      const data = await apiService.upload('/bulk-upload', body);
      const summary = data?.summary || {};
      const lines = Object.entries(summary).map(([sheet, result]: [string, any]) => {
        return `${sheet}: created ${result.created}, already live ${result.skipped}, stopped ${result.errors?.length || 0}`;
      });
      setMessage(lines.join('\n') || 'Upload finished');
    } catch (error: any) {
      setMessage(error?.message || 'Bulk upload failed');
    } finally {
      setUploading('');
    }
  };

  if (!isSuperAdmin) {
    return (
      <ScreenShell title="Bulk upload">
        <EmptyState title="Access denied" message="Only Super Admin can bulk upload company data." />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell title="Bulk upload">
      <PageSection>
        <Text style={styles.help}>
          Save Financial Year on Roles & Permissions first. Then upload the company workbook. Blank cells stay blank.
          Role permission ticks stay on Roles & Permissions.
          School owner_role can be Sales BDE, Executive, Executive Manager, Zonal Manager, Regional Manager, or Admin.
          A BDE uses clusterName and is connected to a Zonal Manager, Regional Manager, or Admin. Zone stays on the Zonal Manager.
          A Regional Manager can have a Zonal Manager or a direct BDE. A Zonal Manager has BDEs.
        </Text>
        <Text style={styles.status}>Financial Year: {financialYearSaved ? 'Saved' : 'Not saved yet'}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
        <WebButton
          title={uploading === 'company' ? 'Uploading…' : 'Upload company workbook'}
          onPress={() => upload()}
          disabled={!!uploading || !financialYearSaved}
          loading={uploading === 'company'}
        />
      </PageSection>
      <PageSection>
        <ScrollView>
          {sheets.map((sheet, index) => (
            <View key={sheet.name} style={styles.sheet}>
              <Text style={styles.sheetTitle}>
                {index + 1}. {sheet.name}
              </Text>
              <Text style={styles.columns}>{sheet.columns.join(', ')}</Text>
            </View>
          ))}
        </ScrollView>
      </PageSection>
      <PageSection>
        <Text style={styles.sheetTitle}>Separate bulk upload options</Text>
        <Text style={styles.help}>Each option has its own fixed workbook. Extra columns or extra sheets are rejected.</Text>
        {separate.map((option, index) => (
          <View key={option.key} style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              {index + 1}. {option.title}
            </Text>
            <Text style={styles.columns}>{option.note}</Text>
            {option.sheets.map((sheet) => (
              <Text key={sheet.name} style={styles.columns}>
                {sheet.name}: {sheet.columns.join(', ')}
              </Text>
            ))}
            <WebButton
              title={uploading === option.key ? 'Uploading…' : `Upload ${option.filename}`}
              onPress={() => upload(option)}
              disabled={!!uploading}
              loading={uploading === option.key}
            />
          </View>
        ))}
      </PageSection>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  help: { fontSize: 13, color: colors.textSecondary, lineHeight: 18, marginBottom: 8 },
  status: { fontSize: 13, color: colors.textPrimary, marginBottom: 8 },
  message: { fontSize: 13, color: colors.textPrimary, marginBottom: 8 },
  sheet: { borderWidth: 1, borderColor: '#EEF2F7', borderRadius: 12, padding: 10, marginBottom: 8 },
  sheetTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary, marginBottom: 4 },
  columns: { fontSize: 13, color: colors.textSecondary },
});
