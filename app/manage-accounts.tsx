
import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, Modal } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useApp } from '../context/AppContext';
import { addAccount, updateAccount, Account, checkTransactionsExistForAccount, deleteAccount, getDatabase, initDatabase } from '../services/database';
import { ConfirmActionSheet, ConfirmActionType } from '../components/ConfirmActionSheet';
import { SwipeableRow } from '../components/SwipeableRow';
import { Plus, X } from 'lucide-react-native';
import { formatCurrency } from '../utils/currency';
import { Colors, Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from 'expo-router';
export default function ManageAccountsScreen() {
    const router = useRouter();
    const { accounts, refreshData } = useApp();
    const { colors } = useTheme();

    const [modalVisible, setModalVisible] = useState(false);
    const [editingAccount, setEditingAccount] = useState<Account | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [confirmSheet, setConfirmSheet] = useState<{
        title: string;
        description: string;
        confirmLabel: string;
        actionType: ConfirmActionType;
        onConfirm: () => void;
    } | null>(null);

    // Form State
    const [name, setName] = useState('');
    const [balance, setBalance] = useState('');
    const [type, setType] = useState('General');

    const openAdd = () => {
        setEditingAccount(null);
        setName('');
        setBalance('');
        setType('General');
        setErrors({});
        setModalVisible(true);
    };

    const openEdit = (acc: Account) => {
        setEditingAccount(acc);
        setName(acc.name);
        setBalance(acc.balance.toString());
        setType(acc.type);
        setErrors({});
        setModalVisible(true);
    };

    const handleDelete = async (account: Account) => {
        try {
            await initDatabase();
            const db = getDatabase();
            const hasTransactions = await checkTransactionsExistForAccount(account.id);
            
            const schedResult = await db.getFirstAsync<{count: number}>(
                'SELECT COUNT(*) as count FROM scheduled_expenses WHERE account_id = ? AND is_active = 1',
                [account.id]
            );
            const hasScheduled = (schedResult?.count || 0) > 0;

            if (hasTransactions || hasScheduled) {
                const parts = [];
                if (hasTransactions) parts.push('transactions');
                if (hasScheduled) parts.push('scheduled expenses');
                setConfirmSheet({
                    title: '🔒 Account In Use',
                    description: `This account is linked to existing ${parts.join(' and ')}. Please reassign or remove them before deleting this account.`,
                    confirmLabel: 'Got It',
                    actionType: 'info',
                    onConfirm: () => setConfirmSheet(null)
                });
                return;
            }
            
            setConfirmSheet({
                title: 'Delete Account?',
                description: `Are you sure you want to delete "${account.name}"? This action cannot be undone.`,
                confirmLabel: 'Delete',
                actionType: 'delete',
                onConfirm: async () => {
                    setConfirmSheet(null);
                    await deleteAccount(account.id);
                    await refreshData();
                }
            });
        } catch (_e) {
            Alert.alert("Error", "Failed to check account dependencies");
        }
    };

    const handleSave = async () => {
        const bal = parseFloat(balance);
        const newErrors: Record<string, string> = {};
        if (!name) newErrors.name = 'Account name is required';
        if (isNaN(bal)) newErrors.balance = 'Valid balance is required';

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }
        setErrors({});

        try {
            if (editingAccount) {
                await updateAccount(editingAccount.id, name, bal, type);
            } else {
                await addAccount(name, bal, type);
            }
            await refreshData();
            setModalVisible(false);
        } catch (_e) {
            Alert.alert('Error', 'Failed to save account');
        }
    };

    const renderItem = ({ item }: { item: Account }) => (
        <SwipeableRow
            onEdit={() => openEdit(item)}
            onDelete={() => handleDelete(item)}
        >
            <View style={[styles.card, { backgroundColor: colors.white }]}>
                <View>
                    <Text style={[styles.accName, { color: colors.gray[900] }]}>{item.name}</Text>
                    <Text style={[styles.accType, { color: colors.gray[500] }]}>{item.type}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                    <Text style={[styles.accBalance, { color: colors.gray[900] }]}>{formatCurrency(item.balance)}</Text>
                </View>
            </View>
        </SwipeableRow>
    );

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
                <View style={[styles.header, { backgroundColor: colors.white, borderBottomColor: colors.gray[100] }]}>
                    <Text style={[styles.title, { color: colors.gray[900] }]}>Your Accounts</Text>
                    <TouchableOpacity onPress={openAdd} style={[styles.addBtn, { backgroundColor: colors.primary[600] }]}>
                        <Plus size={24} color="#fff" />
                    </TouchableOpacity>
                </View>

                <FlatList
                    data={accounts}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={renderItem}
                    contentContainerStyle={{ padding: 16 }}
                />

                <Modal visible={modalVisible} animationType="slide" transparent>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalContent, { backgroundColor: colors.white }]}>
                            <View style={styles.modalHeader}>
                                <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>{editingAccount ? 'Edit Account' : 'New Account'}</Text>
                                <TouchableOpacity onPress={() => setModalVisible(false)}>
                                    <X size={24} color={colors.gray[600] || '#333'} />
                                </TouchableOpacity>
                            </View>

                            <View style={{ gap: 16 }}>
                                <TextInput
                                    placeholder="Account Name (e.g., Bank)"
                                    placeholderTextColor={colors.gray[400]}
                                    value={name}
                                    onChangeText={(val) => {
                                        setName(val);
                                        if (errors.name) setErrors(prev => ({...prev, name: ''}));
                                    }}
                                    style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }, errors.name && { borderColor: Colors.danger[300] }]}
                                />
                                {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}

                                <TextInput
                                    placeholder="Starting Balance"
                                    placeholderTextColor={colors.gray[400]}
                                    value={balance}
                                    onChangeText={(val) => {
                                        setBalance(val);
                                        if (errors.balance) setErrors(prev => ({...prev, balance: ''}));
                                    }}
                                    keyboardType="numeric"
                                    style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }, errors.balance && { borderColor: Colors.danger[300] }]}
                                />
                                {errors.balance && <Text style={styles.errorText}>{errors.balance}</Text>}

                                <TextInput
                                    placeholder="Account Type (e.g., Savings)"
                                    placeholderTextColor={colors.gray[400]}
                                    value={type}
                                    onChangeText={setType}
                                    style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                                />
                            </View>

                            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.primary[600] }]} onPress={handleSave}>
                                <Text style={styles.saveText}>Save Account</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>

                {confirmSheet && (
                    <ConfirmActionSheet
                        visible={!!confirmSheet}
                        title={confirmSheet.title}
                        description={confirmSheet.description}
                        confirmLabel={confirmSheet.confirmLabel}
                        actionType={confirmSheet.actionType}
                        onConfirm={confirmSheet.onConfirm}
                        onCancel={() => setConfirmSheet(null)}
                    />
                )}
            </View>
        </GestureHandlerRootView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.gray[50],
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        paddingTop: 60,
        backgroundColor: Colors.white,
        borderBottomWidth: 1,
        borderBottomColor: Colors.gray[100],
    },
    title: {
        fontSize: Typography.size.xxl,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    addBtn: {
        backgroundColor: Colors.primary[600],
        borderRadius: 20,
        padding: 8,
    },
    card: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        padding: 16,
        backgroundColor: Colors.white,
        borderRadius: Layout.radius.lg,
        marginBottom: 12,
        ...Layout.shadows.sm,
    },
    accName: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    accType: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.regular,
        color: Colors.gray[500],
        marginTop: 24,
    },
    errorText: {
        fontSize: 12,
        color: Colors.danger[600],
        fontFamily: Typography.family.medium,
        marginTop: -12,
        marginLeft: 4,
    },
    accBalance: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 20,
    },
    modalContent: {
        backgroundColor: Colors.white,
        borderRadius: Layout.radius.xl,
        padding: 24,
        ...Layout.shadows.lg,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: Typography.size.xl,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    input: {
        backgroundColor: Colors.gray[50],
        padding: 16,
        borderRadius: Layout.radius.lg,
        marginBottom: 16,
        fontSize: Typography.size.md,
        fontFamily: Typography.family.medium,
        color: Colors.gray[900],
        borderWidth: 1,
        borderColor: Colors.gray[100],
    },
    saveBtn: {
        backgroundColor: Colors.primary[600],
        padding: 16,
        borderRadius: Layout.radius.lg,
        alignItems: 'center',
        marginTop: 8,
        ...Layout.shadows.sm,
    },
    saveText: {
        color: Colors.white,
        fontFamily: Typography.family.bold,
        fontSize: Typography.size.md,
    },
});
