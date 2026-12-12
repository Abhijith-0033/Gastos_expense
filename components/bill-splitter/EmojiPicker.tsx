import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { GROUP_EMOJIS } from '../../services/billSplitterEngine';
import { Colors, Layout } from '../../constants/Theme';

interface EmojiPickerProps {
  selected: string;
  onSelect: (emoji: string) => void;
}

/**
 * EmojiPicker
 * Visual picker for group icons with selected highlight
 */
export const EmojiPicker: React.FC<EmojiPickerProps> = ({ selected, onSelect }) => {
  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollList}
      >
        {GROUP_EMOJIS.map((emoji, index) => {
          const isSelected = selected === emoji;
          return (
            <TouchableOpacity
              key={`${emoji}-${index}`}
              style={[
                styles.emojiBtn,
                isSelected && styles.emojiBtnSelected,
              ]}
              onPress={() => onSelect(emoji)}
              activeOpacity={0.7}
            >
              <Text style={styles.emojiText}>{emoji}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: Layout.spacing.sm,
  },
  scrollList: {
    paddingVertical: Layout.spacing.xs,
    paddingHorizontal: Layout.spacing.xs,
    gap: Layout.spacing.sm,
  },
  emojiBtn: {
    width: 48,
    height: 48,
    borderRadius: Layout.radius.md,
    backgroundColor: Colors.gray[100],
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiBtnSelected: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[600],
    transform: [{ scale: 1.05 }],
  },
  emojiText: {
    fontSize: 24,
  },
});
