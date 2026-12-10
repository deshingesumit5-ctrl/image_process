import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { useAuth } from '../auth';
import {
  AvatarCircle,
  Card,
  PageContainer,
  PillButton,
} from '../components/ui';
import { COLORS, FONT_FAMILY, RADII, getInitials } from '../theme';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ProfileScreen() {
  const { user, token, logout, updateUserSession } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setName(user?.name || '');
    setEmail(user?.email || '');
  }, [user?.name, user?.email]);

  const save = async () => {
    setError('');
    setSuccess('');

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setError('Full name is required.');
      return;
    }
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    const wantsPasswordChange = Boolean(password || confirmPassword || current);
    if (wantsPasswordChange) {
      if (!password) {
        setError('Please enter a new password (min. 8 characters).');
        return;
      }
      if (!current) {
        setError('Please enter your current password to set a new password.');
        return;
      }
      if (password.length < 8) {
        setError('New password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('New passwords do not match.');
        return;
      }
    }

    try {
      setBusy(true);
      const res = await api.updateProfile(token, {
        name: trimmedName,
        email: normalizedEmail,
        ...(password
          ? {
              password,
              password_confirmation: confirmPassword,
              current_password: current,
            }
          : {}),
      });

      const updatedUser = res?.user || {
        ...user,
        name: trimmedName,
        email: normalizedEmail,
      };
      await updateUserSession(updatedUser);
      setName(updatedUser.name || trimmedName);
      setEmail(updatedUser.email || normalizedEmail);
      setCurrent('');
      setPassword('');
      setConfirmPassword('');
      setSuccess(
        password
          ? 'Profile and password updated. You can sign in immediately with your new credentials.'
          : 'Profile updated successfully.',
      );
    } catch (e) {
      setError(e?.message || 'Failed to update profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer maxWidth={580}>
      <Card style={styles.profileCard}>
        <AvatarCircle initials={getInitials(user?.name)} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.userName}>{user?.name || 'Sales Staff'}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>
          {user?.role ? (
            <View style={styles.roleBadge}>
              <Text style={styles.roleText}>{user.role}</Text>
            </View>
          ) : null}
        </View>
      </Card>

      <Card style={styles.formCard}>
        <Text style={styles.sectionTitle}>Profile Settings</Text>

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color={COLORS.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {success ? (
          <View style={styles.successBox}>
            <Ionicons name="checkmark-circle-outline" size={16} color={COLORS.primaryText} />
            <Text style={styles.successText}>{success}</Text>
          </View>
        ) : null}

        <Text style={styles.label}>Full Name</Text>
        <View style={styles.inputWrap}>
          <Ionicons name="person-outline" size={17} color={COLORS.textMuted} />
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor={COLORS.textLight}
            style={styles.input}
          />
        </View>

        <Text style={styles.label}>Email Address</Text>
        <View style={styles.inputWrap}>
          <Ionicons name="mail-outline" size={17} color={COLORS.textMuted} />
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="your.email@example.com"
            placeholderTextColor={COLORS.textLight}
            style={styles.input}
          />
        </View>

        <Text style={styles.label}>Current Password</Text>
        <View style={styles.inputWrap}>
          <Ionicons name="lock-closed-outline" size={17} color={COLORS.textMuted} />
          <TextInput
            value={current}
            onChangeText={setCurrent}
            placeholder="Required only when changing password"
            placeholderTextColor={COLORS.textLight}
            secureTextEntry={!showCurrent}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Pressable onPress={() => setShowCurrent((v) => !v)} hitSlop={8}>
            <Ionicons
              name={showCurrent ? 'eye-off-outline' : 'eye-outline'}
              size={18}
              color={COLORS.textMuted}
            />
          </Pressable>
        </View>

        <Text style={styles.label}>New Password (min. 8 characters)</Text>
        <View style={styles.inputWrap}>
          <Ionicons name="key-outline" size={17} color={COLORS.textMuted} />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Leave blank to keep current password"
            placeholderTextColor={COLORS.textLight}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={18}
              color={COLORS.textMuted}
            />
          </Pressable>
        </View>

        <Text style={styles.label}>Confirm New Password</Text>
        <View style={styles.inputWrap}>
          <Ionicons name="shield-checkmark-outline" size={17} color={COLORS.textMuted} />
          <TextInput
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Repeat new password"
            placeholderTextColor={COLORS.textLight}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Pressable onPress={() => setShowConfirm((v) => !v)} hitSlop={8}>
            <Ionicons
              name={showConfirm ? 'eye-off-outline' : 'eye-outline'}
              size={18}
              color={COLORS.textMuted}
            />
          </Pressable>
        </View>

        <PillButton
          label={busy ? 'Updating…' : 'Update Profile'}
          icon="checkmark-circle-outline"
          disabled={busy}
          onPress={save}
          style={{ marginTop: 6 }}
        />

        <PillButton
          label="Logout"
          icon="log-out-outline"
          variant="danger"
          disabled={busy}
          onPress={logout}
          style={{ marginTop: 12 }}
        />
      </Card>
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 16,
  },
  userName: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textDark,
    fontFamily: FONT_FAMILY,
  },
  userEmail: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
    fontFamily: FONT_FAMILY,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roleText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryText,
    fontFamily: FONT_FAMILY,
  },
  formCard: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textDark,
    marginBottom: 14,
    fontFamily: FONT_FAMILY,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.sm,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '500',
    fontFamily: FONT_FAMILY,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADII.sm,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  successText: {
    flex: 1,
    color: COLORS.primaryText,
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONT_FAMILY,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textDark,
    marginBottom: 6,
    fontFamily: FONT_FAMILY,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    minHeight: 48,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textBody,
    paddingVertical: 10,
    fontFamily: FONT_FAMILY,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null),
  },
});
