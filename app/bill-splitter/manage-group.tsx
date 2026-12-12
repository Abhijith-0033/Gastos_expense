import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Plus, Trash2, Check } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Layout, Typography } from '../../constants/Theme';
import {
  addGroup,
  updateGroup,
  getGroupById,
  addMember,
  updateMemberName,
  updateMemberUpi,
  getGroupMembers,
} from '../../services/billSplitter';
import { EmojiPicker } from '../../components/bill-splitter/EmojiPicker';

interface MemberState {
  id?: number;
  name: string;
  upi_id?: string;
}

const MY_MEMBER_KEY = (groupId: number) => `bill_splitter_me_${groupId}`;

export default function ManageGroupScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const isEditing = !!params.id;
  const groupId = params.id ? parseInt(params.id as string, 10) : null;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [emoji, setEmoji] = useState('🧾');
  const [members, setMembers] = useState<MemberState[]>([
    { name: '', upi_id: '' },
    { name: '', upi_id: '' },
  ]);
  const [selectedMeIndex, setSelectedMeIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEditing);

  const loadGroupData = useCallback(async () => {
    try {
      const [group, groupMembers] = await Promise.all([
        getGroupById(groupId!),
        getGroupMembers(groupId!),
      ]);

      if (group) {
        setName(group.name);
        setDescription(group.description || '');
        setEmoji(group.emoji || '🧾');

        const mappedMembers: MemberState[] = groupMembers.map(m => ({
          id: m.id,
          name: m.name,
          upi_id: m.upi_id || '',
        }));
        setMembers(mappedMembers);

        // Check if there is a saved "me" member
        const storedMeId = await AsyncStorage.getItem(MY_MEMBER_KEY(groupId!));
        if (storedMeId) {
          const idx = mappedMembers.findIndex(m => m.id === parseInt(storedMeId, 10));
          if (idx >= 0) setSelectedMeIndex(idx);
        }
      }
    } catch (_e) {
      Alert.alert('Error', 'Failed to load group details');
      router.back();
    } finally {
      setInitialLoading(false);
    }
  }, [groupId, router]);

  useEffect(() => {
    if (isEditing && groupId) {
      loadGroupData();
    }
  }, [isEditing, groupId, loadGroupData]);

  const handleMemberNameChange = (text: string, index: number) => {
    const updated = [...members];
    updated[index] = { ...updated[index], name: text };
    setMembers(updated);
  };

  const handleMemberUpiChange = (text: string, index: number) => {
    const updated = [...members];
    updated[index] = { ...updated[index], upi_id: text };
    setMembers(updated);
  };

  const addMemberSlot = () => {
    setMembers(prev => [...prev, { name: '', upi_id: '' }]);
  };

  const removeMemberSlot = (index: number) => {
    if (members.length <= 2) {
      Alert.alert('Limit', 'A group must have at least 2 members');
      return;
    }

    const member = members[index];
    if (member.id) {
      Alert.alert('Cannot delete here', 'Existing members cannot be removed here to preserve expense history.');
      return;
    }

    setMembers(prev => prev.filter((_, i) => i !== index));
    if (selectedMeIndex >= members.length - 1) {
      setSelectedMeIndex(0);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter a group name');
      return;
    }

    const validMembers = members.filter(m => m.name.trim().length > 0);
    if (validMembers.length < 2) {
      Alert.alert('Required', 'Please add at least 2 members');
      return;
    }

    setLoading(true);
    try {
      let currentGroupId = groupId;

      if (isEditing && currentGroupId) {
        await updateGroup(currentGroupId, name.trim(), description.trim() || undefined, emoji);
      } else {
        currentGroupId = await addGroup(name.trim(), description.trim() || undefined, emoji);
      }

      // Save/update members
      let mySavedMemberId: number | null = null;

      for (let i = 0; i < validMembers.length; i++) {
        const m = validMembers[i];
        if (m.id) {
          await updateMemberName(m.id, m.name.trim());
          await updateMemberUpi(m.id, m.upi_id?.trim() || null);
          if (i === selectedMeIndex) {
            mySavedMemberId = m.id;
          }
        } else {
          await addMember(currentGroupId!, m.name.trim(), m.upi_id?.trim() || undefined);
        }
      }

      // Re-fetch members to get the new IDs for storing "me"
      if (!mySavedMemberId) {
        const freshMembers = await getGroupMembers(currentGroupId!);
        const targetMember = freshMembers[selectedMeIndex] || freshMembers[0];
        if (targetMember) {
          mySavedMemberId = targetMember.id;
        }
      }

      if (mySavedMemberId && currentGroupId) {
        await AsyncStorage.setItem(MY_MEMBER_KEY(currentGroupId), mySavedMemberId.toString());
      }

      router.back();
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to save group');
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[600]} />
      </View>
    );
  }

  const validMembersForMe = members.filter(m => m.name.trim().length > 0);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={Colors.gray[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isEditing ? 'Edit Group' : 'New Group'}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Group Icon Picker */}
        <View style={styles.section}>
          <Text style={styles.label}>Group Icon</Text>
          <EmojiPicker selected={emoji} onSelect={setEmoji} />
        </View>

        {/* Group Name */}
        <View style={styles.section}>
          <Text style={styles.label}>Group Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Goa Trip, Roommates, Dinner Club"
            placeholderTextColor={Colors.gray[400]}
            value={name}
            onChangeText={setName}
          />
        </View>

        {/* Description */}
        <View style={styles.section}>
          <Text style={styles.label}>Description (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Brief description or purpose..."
            placeholderTextColor={Colors.gray[400]}
            value={description}
            onChangeText={setDescription}
          />
        </View>

        {/* Members List */}
        <View style={styles.section}>
          <Text style={styles.label}>Members</Text>
          <Text style={styles.helperText}>
            Add names and optional UPI IDs to enable 1-tap settlements.
          </Text>

          {members.map((member, index) => (
            <View key={`slot-${index}`} style={styles.memberCard}>
              <View style={styles.memberInputsCol}>
                <TextInput
                  style={styles.memberNameInput}
                  placeholder={`Member ${index + 1} Name`}
                  placeholderTextColor={Colors.gray[400]}
                  value={member.name}
                  onChangeText={(text) => handleMemberNameChange(text, index)}
                />
                <TextInput
                  style={styles.memberUpiInput}
                  placeholder="UPI ID (optional, e.g. name@okhdfcbank)"
                  placeholderTextColor={Colors.gray[400]}
                  value={member.upi_id}
                  onChangeText={(text) => handleMemberUpiChange(text, index)}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              {!member.id && members.length > 2 && (
                <TouchableOpacity
                  onPress={() => removeMemberSlot(index)}
                  style={styles.removeBtn}
                >
                  <Trash2 size={18} color={Colors.gray[400]} />
                </TouchableOpacity>
              )}
            </View>
          ))}

          <TouchableOpacity style={styles.addMemberBtn} onPress={addMemberSlot}>
            <Plus size={18} color={Colors.primary[600]} />
            <Text style={styles.addMemberText}>Add Another Member</Text>
          </TouchableOpacity>
        </View>

        {/* "Who is You?" selector */}
        {validMembersForMe.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.label}>Which member are you?</Text>
            <Text style={styles.helperText}>
              Used to personalize your balance cards and "you lent / you owe" calculations.
            </Text>

            <View style={styles.meChipsRow}>
              {validMembersForMe.map((m, idx) => {
                const isSelected = selectedMeIndex === idx;
                return (
                  <TouchableOpacity
                    key={`me-${idx}`}
                    style={[styles.meChip, isSelected && styles.meChipSelected]}
                    onPress={() => setSelectedMeIndex(idx)}
                    activeOpacity={0.7}
                  >
                    {isSelected && <Check size={14} color="white" style={{ marginRight: 4 }} />}
                    <Text
                      style={[
                        styles.meChipText,
                        isSelected && styles.meChipTextSelected,
                      ]}
                    >
                      {m.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Save Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.saveBtn, loading && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.saveBtnText}>
              {isEditing ? 'Save Changes' : 'Create Group'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.lg,
    paddingTop: 60,
    paddingBottom: Layout.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
  },
  backBtn: {
    padding: Layout.spacing.xs,
    marginLeft: -Layout.spacing.xs,
  },
  headerTitle: {
    fontSize: Typography.size.xl,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  scrollContent: {
    padding: Layout.spacing.lg,
    paddingBottom: 120,
  },
  section: {
    marginBottom: Layout.spacing.lg,
  },
  label: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[900],
    marginBottom: Layout.spacing.xs,
  },
  helperText: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    marginBottom: Layout.spacing.sm,
  },
  input: {
    backgroundColor: Colors.gray[50],
    borderWidth: 1,
    borderColor: Colors.gray[200],
    borderRadius: Layout.radius.md,
    padding: Layout.spacing.md,
    fontSize: Typography.size.md,
    color: Colors.gray[900],
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.gray[50],
    borderWidth: 1,
    borderColor: Colors.gray[200],
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.sm,
    marginBottom: Layout.spacing.sm,
  },
  memberInputsCol: {
    flex: 1,
    gap: 6,
  },
  memberNameInput: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    borderRadius: Layout.radius.md,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: 10,
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.gray[900],
  },
  memberUpiInput: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    borderRadius: Layout.radius.md,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: 8,
    fontSize: Typography.size.xs,
    color: Colors.gray[700],
  },
  removeBtn: {
    padding: Layout.spacing.sm,
    marginLeft: Layout.spacing.xs,
  },
  addMemberBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Layout.spacing.md,
    borderWidth: 1.5,
    borderColor: Colors.primary[300],
    borderRadius: Layout.radius.lg,
    borderStyle: 'dashed',
    backgroundColor: Colors.primary[50],
    marginTop: Layout.spacing.xs,
    gap: Layout.spacing.xs,
  },
  addMemberText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.primary[700],
  },
  meChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Layout.spacing.xs,
  },
  meChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Layout.radius.full,
    backgroundColor: Colors.gray[100],
    borderWidth: 1,
    borderColor: Colors.gray[300],
  },
  meChipSelected: {
    backgroundColor: Colors.primary[600],
    borderColor: Colors.primary[600],
  },
  meChipText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.gray[800],
  },
  meChipTextSelected: {
    color: 'white',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.white,
    padding: Layout.spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.gray[100],
  },
  saveBtn: {
    backgroundColor: Colors.primary[600],
    borderRadius: Layout.radius.lg,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: Colors.primary[300],
  },
  saveBtnText: {
    color: 'white',
    fontSize: Typography.size.md,
    fontWeight: '700',
  },
});
