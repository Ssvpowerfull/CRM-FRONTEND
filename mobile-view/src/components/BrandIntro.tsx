import React, { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet } from 'react-native';

/** Two-second icon appear. No backdrop color. */
export default function BrandIntro() {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.86)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 1400, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 1400, useNativeDriver: true }),
    ]).start();
  }, [opacity, scale]);

  return (
    <Animated.View style={[styles.wrap, { opacity }]}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Image source={require('../../assets/viswam-shield.png')} style={styles.icon} resizeMode="contain" accessibilityLabel="Viswam" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 220,
    height: 260,
  },
});
