import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { colors } from '../../theme/colors';
import { apiService } from '../../services/api';
import ScreenShell from '../../ui/ScreenShell';
import { WebInput, WebButton, WebSelect, WebLabel } from '../../ui/WebPrimitives';
import { useAuth } from '../../context/AuthContext';
import { getRoleFlags } from '../../utils/roles';
import { Card, CardTitle, InfoRow, ChipRow, ActionRow, EmptyState } from '../../ui/Kit';

const BDE_ROLES = ['Executive', 'Sales BDE', 'Employee', 'BDE'];
const isBdeRole = (role: string) => BDE_ROLES.includes(String(role || '').trim());

type Zone = { _id: string; name: string };
type Cluster = { _id: string; name: string; zoneId?: { name?: string } | string };
type School = { _id?: string; schoolName?: string; school_name?: string; name?: string; pincode?: string };

function canAssignAreas(user: { role?: string; isSuperAdmin?: boolean } | null) {
  const flags = getRoleFlags(user);
  return flags.isSuperAdmin || flags.isAdmin || !!user?.isSuperAdmin || user?.role === 'Executive';
}

export default function ExecutivesAssignAreasScreen({ navigation }: any) {
  const sheetBottom = useSafeAreaInsets().bottom;
  const { user } = useAuth();
  const [employees, setEmployees] = useState<any[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [allClusters, setAllClusters] = useState<Cluster[]>([]);
  const [zoneClusters, setZoneClusters] = useState<Cluster[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [selectedCluster, setSelectedCluster] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadPage = async () => {
    try {
      setLoading(true);
      const [employeeRows, zoneRows, clusterRows] = await Promise.all([
        apiService.get('/employees?isActive=true'),
        apiService.get('/zones').catch(() => []),
        apiService.get('/clusters').catch(() => []),
      ]);
      setEmployees(Array.isArray(employeeRows) ? employeeRows : []);
      setZones(Array.isArray(zoneRows) ? zoneRows : []);
      setAllClusters(Array.isArray(clusterRows) ? clusterRows : []);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!canAssignAreas(user)) {
      Alert.alert('Access Denied', 'You do not have permission to Assign Areas.');
      navigation.goBack();
      return;
    }
    loadPage();
  }, [user]);

  useEffect(() => {
    const loadClusters = async () => {
      if (!selectedZoneId) {
        setZoneClusters([]);
        return;
      }
      try {
        const data = await apiService.get(`/zones/${selectedZoneId}/clusters`);
        setZoneClusters(Array.isArray(data) ? data : []);
      } catch {
        setZoneClusters([]);
      }
    };
    loadClusters();
  }, [selectedZoneId]);

  useEffect(() => {
    const loadSchools = async () => {
      if (!selectedCluster) {
        setSchools([]);
        return;
      }
      try {
        const list = await apiService.get(`/schools?cluster=${encodeURIComponent(selectedCluster)}`);
        setSchools(Array.isArray(list) ? list : []);
      } catch {
        setSchools([]);
      }
    };
    loadSchools();
  }, [selectedCluster]);

  const openAssignModal = (employee: any) => {
    setSelectedEmployee(employee);
    const zoneMatch = zones.find((zone) => zone.name === employee.zone || zone.name === employee.assignedCity);
    setSelectedZoneId(zoneMatch?._id || '');
    setSelectedCluster(employee.cluster || employee.assignedArea || '');
    setShowAssignModal(true);
  };

  const clusterZoneName = (clusterName: string) => {
    const picked = allClusters.find((cluster) => cluster.name === clusterName);
    return typeof picked?.zoneId === 'object' ? picked.zoneId?.name || '' : '';
  };

  const handleAssignArea = async () => {
    if (!selectedEmployee || !selectedCluster.trim()) {
      Alert.alert('Error', 'Select a cluster to assign');
      return;
    }
    const bde = isBdeRole(selectedEmployee.role);
    const zoneName = zones.find((zone) => zone._id === selectedZoneId)?.name || selectedEmployee.zone || '';

    setAssigning(true);
    try {
      await apiService.put('/executive-managers/assign-area', {
        employeeId: selectedEmployee._id,
        cluster: selectedCluster.trim(),
        area: selectedCluster.trim(),
        zone: bde ? undefined : zoneName || undefined,
      });
      Alert.alert('Success', `Cluster assigned to ${selectedEmployee.name}`);
      setShowAssignModal(false);
      loadPage();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to assign cluster');
    } finally {
      setAssigning(false);
    }
  };

  const searchWords = searchTerm.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filteredEmployees = employees.filter((emp) => {
    const text = [emp.name, emp.email, emp.phone, emp.mobile, emp.role, emp.assignedCity, emp.zone, emp.cluster, emp.assignedArea]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const matchesSearch = searchWords.every((word) => text.includes(word));
    const matchesCity = !cityFilter || emp.assignedCity === cityFilter || emp.zone === cityFilter;
    return matchesSearch && matchesCity;
  });

  const cities = Array.from(new Set(employees.map((emp: any) => emp.assignedCity || emp.zone).filter(Boolean)));
  const bdeSelected = selectedEmployee ? isBdeRole(selectedEmployee.role) : false;
  const clusterItems = (bdeSelected ? allClusters : zoneClusters).map((cluster) => {
    const zoneName = typeof cluster.zoneId === 'object' ? cluster.zoneId?.name : '';
    return {
      label: bdeSelected && zoneName ? `${cluster.name} · ${zoneName}` : cluster.name,
      value: cluster.name,
    };
  });

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading employees...</Text>
      </View>
    );
  }

  return (
    <ScreenShell title="Assign Areas" loading={loading}>
      <WebInput
        placeholder="Search name, email, phone, city, cluster…"
        value={searchTerm}
        onChangeText={setSearchTerm}
      />
      {cities.length > 0 ? (
        <ChipRow
          items={[{ key: '', label: 'All Cities' }, ...cities.map((city) => ({ key: String(city), label: String(city) }))]}
          value={cityFilter}
          onChange={setCityFilter}
        />
      ) : null}
      <View style={{ height: 12 }} />

      {filteredEmployees.length === 0 ? (
        <EmptyState icon="👥" title="No employees found" message={searchTerm || cityFilter ? 'Try a different search or city.' : undefined} />
      ) : (
        filteredEmployees.map((employee) => (
          <Card key={employee._id}>
            <CardTitle title={employee.name || '—'} subtitle={employee.email} badge={employee.role} tone="info" />
            <InfoRow label="Phone" value={employee.phone || employee.mobile || ''} phone />
            <InfoRow label="Zone" value={employee.zone || employee.assignedCity || 'Not assigned'} />
            <InfoRow label="Cluster" value={employee.cluster || employee.assignedArea || 'Not assigned'} />
            <ActionRow>
              <WebButton
                title={employee.cluster || employee.assignedArea ? 'Change cluster' : 'Assign cluster'}
                variant="outline"
                onPress={() => openAssignModal(employee)}
              />
            </ActionRow>
          </Card>
        ))
      )}

      <Modal visible={showAssignModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: sheetBottom }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign Cluster</Text>
              <TouchableOpacity onPress={() => setShowAssignModal(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.modalBody}>
              <InfoRow label="Employee" value={selectedEmployee?.name || ''} />
              <Text style={styles.helper}>
                {bdeSelected
                  ? 'Select the BDE cluster. Zone comes from that cluster. Connected to stays the same.'
                  : 'Select a zone, then a cluster.'}
              </Text>
              {bdeSelected ? (
                <>
                  <WebSelect
                    label="Cluster *"
                    value={selectedCluster}
                    onValueChange={setSelectedCluster}
                    placeholder={allClusters.length ? 'Select cluster' : 'No clusters yet'}
                    items={clusterItems}
                  />
                  {selectedCluster ? (
                    <Text style={styles.helper}>Zone from this cluster: {clusterZoneName(selectedCluster) || '—'}</Text>
                  ) : null}
                </>
              ) : (
                <>
                  <WebSelect
                    label="Zone"
                    value={selectedZoneId}
                    onValueChange={(zoneId) => {
                      setSelectedZoneId(zoneId);
                      setSelectedCluster('');
                    }}
                    placeholder="Select zone"
                    items={zones.map((zone) => ({ label: zone.name, value: zone._id }))}
                  />
                  <View style={{ height: 12 }} />
                  <WebSelect
                    label="Cluster *"
                    value={selectedCluster}
                    onValueChange={setSelectedCluster}
                    placeholder={selectedZoneId ? 'Select cluster' : 'Select zone first'}
                    disabled={!selectedZoneId}
                    items={clusterItems}
                  />
                </>
              )}
              {selectedCluster ? (
                <View style={{ marginTop: 12 }}>
                  <WebLabel>Schools in this cluster</WebLabel>
                  {schools.length === 0 ? (
                    <Text style={styles.helper}>No schools found yet.</Text>
                  ) : (
                    schools.map((school) => (
                      <Text key={school._id || school.schoolName || school.school_name} style={styles.school}>
                        {school.schoolName || school.school_name || school.name}
                        {school.pincode ? ` (${school.pincode})` : ''}
                      </Text>
                    ))
                  )}
                </View>
              ) : null}
            </View>
            <View style={styles.modalFooter}>
              <View style={{ flex: 1 }}>
                <WebButton title="Cancel" variant="outline" onPress={() => setShowAssignModal(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <WebButton
                  title="Assign"
                  onPress={handleAssignArea}
                  disabled={assigning || !selectedCluster.trim()}
                  loading={assigning}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  loadingText: { marginTop: 12, fontSize: 14, color: colors.textSecondary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.backgroundLight, borderTopLeftRadius: 14, borderTopRightRadius: 14, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  modalClose: { fontSize: 20, color: colors.textSecondary },
  modalBody: { padding: 16 },
  modalFooter: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 },
  helper: { fontSize: 13, color: colors.textSecondary, marginTop: 8, marginBottom: 8 },
  school: { fontSize: 13, color: colors.textPrimary, marginTop: 4 },
});
