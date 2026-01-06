import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Circle, G } from "react-native-svg";

interface CircularProgressProps {
  size: number;
  strokeWidth: number;
  progress: number; // 0-100
  progressColor: string;
  backgroundColor?: string;
  children?: React.ReactNode;
}

export function CircularProgress({
  size,
  strokeWidth,
  progress,
  progressColor,
  backgroundColor = "#e5e7eb",
  children,
}: CircularProgressProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const progressOffset = circumference - (Math.min(progress, 100) / 100) * circumference;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
          {/* Background circle */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={backgroundColor}
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          {/* Progress circle */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={progressColor}
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={progressOffset}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      {/* Center content */}
      <View style={[styles.centerContent, { width: size, height: size }]}>
        {children}
      </View>
    </View>
  );
}

interface GoalDonutProps {
  current: number; // in cents
  goal: number; // in cents
  label: string;
  size?: "small" | "medium" | "large";
  color?: string;
  showPercentage?: boolean;
}

export function GoalDonut({
  current,
  goal,
  label,
  size = "medium",
  color = "#22c55e",
  showPercentage = true,
}: GoalDonutProps) {
  const percentage = goal > 0 ? Math.min((current / goal) * 100, 100) : 0;

  const sizeConfig = {
    small: { diameter: 64, stroke: 6, amountSize: 11, labelSize: 10 },
    medium: { diameter: 80, stroke: 7, amountSize: 13, labelSize: 11 },
    large: { diameter: 110, stroke: 8, amountSize: 16, labelSize: 12 },
  };

  const config = sizeConfig[size];

  const formatCurrency = (cents: number) => {
    if (cents >= 100000) {
      return `$${(cents / 100000).toFixed(1)}k`;
    }
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(cents / 100);
  };

  return (
    <View style={styles.donutContainer}>
      <CircularProgress
        size={config.diameter}
        strokeWidth={config.stroke}
        progress={percentage}
        progressColor={color}
      >
        <View style={styles.donutContent}>
          {showPercentage ? (
            <Text style={[styles.percentText, { fontSize: config.amountSize, color }]}>
              {Math.round(percentage)}%
            </Text>
          ) : (
            <Text style={[styles.amountText, { fontSize: config.amountSize, color }]}>
              {formatCurrency(current)}
            </Text>
          )}
        </View>
      </CircularProgress>
      <Text style={[styles.labelText, { fontSize: config.labelSize }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centerContent: {
    position: "absolute",
    top: 0,
    left: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  donutContainer: {
    alignItems: "center",
  },
  donutContent: {
    alignItems: "center",
    justifyContent: "center",
  },
  percentText: {
    fontWeight: "700",
  },
  amountText: {
    fontWeight: "700",
  },
  labelText: {
    marginTop: 8,
    color: "#8e8e93",
    textAlign: "center",
  },
});
