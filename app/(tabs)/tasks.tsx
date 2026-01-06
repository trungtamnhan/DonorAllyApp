import { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  CalendarDays,
  Calendar,
  Inbox,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Phone,
  Users,
  Heart,
  Handshake,
  Circle,
  Clock,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  PlusCircle,
  Check,
  User,
} from "lucide-react-native";
import { useLocalSearchParams } from "expo-router";
import { supabase } from "@/lib/supabase/client";
import { TaskWithPerson } from "@/types/database";
import { useTheme } from "@/hooks/useTheme";

type FilterType = "today" | "scheduled" | "all" | "completed" | "overdue";
type TaskTypeFilter = "follow_up" | "call" | "meeting" | "thank_you" | "personal_touch" | null;
type ViewMode = "cards" | "list" | "search";

interface TaskCounts {
  today: number;
  scheduled: number;
  all: number;
  completed: number;
  overdue: number;
}

interface TaskTypeCounts {
  follow_up: number;
  call: number;
  meeting: number;
  thank_you: number;
  personal_touch: number;
}

// Task type configuration with colors and Lucide icons
const taskTypes = [
  { type: "follow_up", label: "Follow-ups", Icon: MessageSquare, color: "#a855f7" },
  { type: "call", label: "Calls", Icon: Phone, color: "#3b82f6" },
  { type: "meeting", label: "Meetings", Icon: Users, color: "#22c55e" },
  { type: "thank_you", label: "Thank You", Icon: Heart, color: "#ec4899" },
  { type: "personal_touch", label: "Personal Touch", Icon: Handshake, color: "#f97316" },
] as const;

export default function TasksScreen() {
  const { colors, isDark } = useTheme();
  const params = useLocalSearchParams<{ filter?: string }>();
  const [tasks, setTasks] = useState<TaskWithPerson[]>([]);
  const [allTasks, setAllTasks] = useState<TaskWithPerson[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType | null>(null);
  const [taskTypeFilter, setTaskTypeFilter] = useState<TaskTypeFilter>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [showNewReminder, setShowNewReminder] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<TaskWithPerson[]>([]);
  const [counts, setCounts] = useState<TaskCounts>({
    today: 0,
    scheduled: 0,
    all: 0,
    completed: 0,
    overdue: 0,
  });
  const [typeCounts, setTypeCounts] = useState<TaskTypeCounts>({
    follow_up: 0,
    call: 0,
    meeting: 0,
    thank_you: 0,
    personal_touch: 0,
  });

  // Dynamic styles based on theme
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#f2f2f7" },
    header: { backgroundColor: isDark ? "#000" : "#f2f2f7" },
    title: { color: colors.text },
    searchBar: { backgroundColor: isDark ? "#1c1c1e" : "#e5e5ea" },
    searchInput: { color: isDark ? "#fff" : "#000" },
    filterCard: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
    filterCardText: { color: isDark ? "#fff" : "#000" },
    filterCardCount: { color: isDark ? "#fff" : "#000" },
    sectionTitle: { color: isDark ? "#8e8e93" : "#6b7280" },
    taskRow: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
    taskTitle: { color: isDark ? "#fff" : "#000" },
    taskNotes: { color: isDark ? "#8e8e93" : "#8e8e93" },
    taskDate: { color: "#007aff" },
    separator: { backgroundColor: isDark ? "#38383a" : "#c6c6c8" },
    newReminderText: { color: "#007aff" },
    modalBackground: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
    modalHeader: { backgroundColor: isDark ? "#2c2c2e" : "#f2f2f7" },
    modalTitle: { color: isDark ? "#fff" : "#000" },
    modalInput: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      color: isDark ? "#fff" : "#000",
      borderColor: isDark ? "#38383a" : "#c6c6c8",
    },
    emptyText: { color: colors.textSecondary },
    taskTypeRow: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
  }), [colors, isDark]);

  const fetchAllTasks = useCallback(async (refresh = false) => {
    if (refresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    try {
      const { data: allData, error: allError } = await supabase
        .from("tasks")
        .select("*, person:people(id, first_name, last_name)")
        .order("due_at", { ascending: true });

      if (allError) {
        console.error("Error fetching tasks:", allError);
        return;
      }

      const taskList = allData || [];
      setAllTasks(taskList);

      // Calculate counts
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const todayEnd = new Date(todayStart);
      todayEnd.setDate(todayEnd.getDate() + 1);

      const newCounts: TaskCounts = {
        today: 0,
        scheduled: 0,
        all: 0,
        completed: 0,
        overdue: 0,
      };

      const newTypeCounts: TaskTypeCounts = {
        follow_up: 0,
        call: 0,
        meeting: 0,
        thank_you: 0,
        personal_touch: 0,
      };

      taskList.forEach((task) => {
        if (task.completed_at) {
          newCounts.completed++;
        } else {
          newCounts.all++;

          // Count by task type (only incomplete tasks)
          if (task.task_type && task.task_type in newTypeCounts) {
            newTypeCounts[task.task_type as keyof TaskTypeCounts]++;
          }

          if (task.due_at) {
            const dueDate = new Date(task.due_at);
            if (dueDate < todayStart) {
              newCounts.overdue++;
            } else if (dueDate >= todayStart && dueDate < todayEnd) {
              newCounts.today++;
            }
            newCounts.scheduled++;
          }
        }
      });

      setCounts(newCounts);
      setTypeCounts(newTypeCounts);

      // Filter tasks based on current filter
      if (filter) {
        filterTasks(taskList, filter, taskTypeFilter);
      }
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [filter, taskTypeFilter]);

  const filterTasks = (taskList: TaskWithPerson[], filterType: FilterType, typeFilter: TaskTypeFilter = null) => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    let filtered: TaskWithPerson[];

    switch (filterType) {
      case "today":
        filtered = taskList.filter((task) => {
          if (task.completed_at) return false;
          if (!task.due_at) return false;
          const dueDate = new Date(task.due_at);
          return dueDate >= todayStart && dueDate < todayEnd;
        });
        break;
      case "scheduled":
        filtered = taskList.filter((task) => !task.completed_at && task.due_at);
        break;
      case "all":
        filtered = taskList.filter((task) => !task.completed_at);
        break;
      case "overdue":
        filtered = taskList.filter((task) => {
          if (task.completed_at || !task.due_at) return false;
          return new Date(task.due_at) < todayStart;
        });
        break;
      case "completed":
        filtered = taskList.filter((task) => task.completed_at);
        break;
      default:
        filtered = [];
    }

    // Apply task type filter
    if (typeFilter) {
      filtered = filtered.filter((task) => task.task_type === typeFilter);
    }

    setTasks(filtered);
  };

  // Search functionality
  useEffect(() => {
    if (searchQuery.trim() && viewMode === "search") {
      const query = searchQuery.toLowerCase();
      const results = allTasks.filter((task) => {
        const titleMatch = task.title.toLowerCase().includes(query);
        const descMatch = task.description?.toLowerCase().includes(query);
        const personMatch = task.person
          ? `${task.person.first_name} ${task.person.last_name || ""}`.toLowerCase().includes(query)
          : false;
        return titleMatch || descMatch || personMatch;
      });
      setSearchResults(results);
    } else {
      setSearchResults([]);
    }
  }, [searchQuery, allTasks, viewMode]);

  useEffect(() => {
    fetchAllTasks();
  }, []);

  // Handle filter param from navigation (e.g., from Support page)
  useEffect(() => {
    if (params.filter) {
      const validFilters: TaskTypeFilter[] = ["follow_up", "call", "meeting", "thank_you", "personal_touch"];
      if (validFilters.includes(params.filter as TaskTypeFilter)) {
        setTaskTypeFilter(params.filter as TaskTypeFilter);
        setFilter("all"); // Show all tasks filtered by type
        setViewMode("list");
      }
    }
  }, [params.filter]);

  useEffect(() => {
    if (filter && allTasks.length > 0) {
      filterTasks(allTasks, filter, taskTypeFilter);
    }
  }, [filter, taskTypeFilter, allTasks]);

  const onRefresh = useCallback(() => {
    fetchAllTasks(true);
  }, [fetchAllTasks]);

  const selectFilter = (filterType: FilterType) => {
    setFilter(filterType);
    setTaskTypeFilter(null);
    setViewMode("list");
  };

  const selectTaskType = (type: TaskTypeFilter) => {
    if (taskTypeFilter === type) {
      setTaskTypeFilter(null);
    } else {
      setTaskTypeFilter(type);
      if (!filter) {
        setFilter("all");
      }
      setViewMode("list");
    }
  };

  const goBack = () => {
    setFilter(null);
    setTaskTypeFilter(null);
    setViewMode("cards");
    setSearchQuery("");
  };

  const startSearch = () => {
    setViewMode("search");
  };

  const cancelSearch = () => {
    setSearchQuery("");
    setViewMode("cards");
  };

  const toggleTaskComplete = async (task: TaskWithPerson) => {
    const newCompletedAt = task.completed_at ? null : new Date().toISOString();

    // Optimistic update
    const updateTask = (t: TaskWithPerson) =>
      t.id === task.id ? { ...t, completed_at: newCompletedAt } : t;

    setTasks((prev) => prev.map(updateTask));
    setAllTasks((prev) => prev.map(updateTask));
    setSearchResults((prev) => prev.map(updateTask));

    const { error } = await supabase
      .from("tasks")
      .update({ completed_at: newCompletedAt })
      .eq("id", task.id);

    if (error) {
      console.error("Error updating task:", error);
      fetchAllTasks();
      return;
    }

    // Refresh counts
    fetchAllTasks();
  };

  const handleNewReminder = async () => {
    if (!newTitle.trim()) return;

    setIsAddingTask(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user.id)
        .single();

      if (!profile?.organization_id) return;

      const dueAt = new Date();
      dueAt.setHours(17, 0, 0, 0);

      const { error } = await supabase.from("tasks").insert({
        organization_id: profile.organization_id,
        assigned_to: user.id,
        created_by: user.id,
        title: newTitle.trim(),
        description: newNotes.trim() || null,
        task_type: "follow_up",
        due_at: dueAt.toISOString(),
      });

      if (error) throw error;

      setNewTitle("");
      setNewNotes("");
      setShowNewReminder(false);
      fetchAllTasks();
    } catch (error) {
      console.error("Error adding task:", error);
    } finally {
      setIsAddingTask(false);
    }
  };

  const formatDueDate = (dateString: string | null) => {
    if (!dateString) return "";

    const date = new Date(dateString);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);

    if (date >= todayStart && date < tomorrowStart) {
      return "Today";
    }

    const diff = date.getTime() - now.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days < 0) {
      return `${Math.abs(days)}d overdue`;
    }
    if (days === 1) {
      return "Tomorrow";
    }
    if (days < 7) {
      return date.toLocaleDateString("en-US", { weekday: "short" });
    }
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const isOverdue = (dateString: string | null, completed: string | null) => {
    if (completed || !dateString) return false;
    return new Date(dateString) < new Date();
  };

  const getFilterTitle = () => {
    if (taskTypeFilter) {
      const type = taskTypes.find(t => t.type === taskTypeFilter);
      return type?.label || "";
    }
    switch (filter) {
      case "today": return "Today";
      case "scheduled": return "Scheduled";
      case "all": return "All";
      case "overdue": return "Overdue";
      case "completed": return "Done";
      default: return "";
    }
  };

  const getFilterColor = () => {
    if (taskTypeFilter) {
      const type = taskTypes.find(t => t.type === taskTypeFilter);
      return type?.color || "#007aff";
    }
    switch (filter) {
      case "today": return "#3b82f6"; // Blue
      case "scheduled": return "#ef4444"; // Red
      case "all": return isDark ? "#fff" : "#000";
      case "overdue": return "#f97316"; // Orange
      case "completed": return "#22c55e"; // Green
      default: return "#007aff";
    }
  };

  const getTaskTypeColor = (taskType: string | null) => {
    const type = taskTypes.find(t => t.type === taskType);
    return type?.color || "#8e8e93";
  };

  const renderTask = ({ item, index }: { item: TaskWithPerson; index: number }, taskList: TaskWithPerson[], accentColor: string = "#007aff") => {
    const isFirst = index === 0;
    const isLast = index === taskList.length - 1;
    const taskTypeColor = getTaskTypeColor(item.task_type);

    return (
      <View>
        <TouchableOpacity
          style={[
            styles.taskRow,
            themedStyles.taskRow,
            isFirst && styles.taskRowFirst,
            isLast && styles.taskRowLast,
          ]}
          activeOpacity={0.6}
        >
          <TouchableOpacity
            style={[
              styles.checkbox,
              item.completed_at && styles.checkboxChecked,
              { borderColor: item.completed_at ? accentColor : isDark ? "#48484a" : "#c7c7cc" },
              item.completed_at && { backgroundColor: accentColor },
            ]}
            onPress={() => toggleTaskComplete(item)}
          >
            {item.completed_at && (
              <Check size={12} color="#fff" strokeWidth={3} />
            )}
          </TouchableOpacity>
          <View style={styles.taskContent}>
            <Text
              style={[
                styles.taskTitle,
                themedStyles.taskTitle,
                item.completed_at && styles.taskTitleCompleted,
              ]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            <View style={styles.taskMeta}>
              {item.task_type && (() => {
                const taskType = taskTypes.find(t => t.type === item.task_type);
                const TaskIcon = taskType?.Icon || Circle;
                return (
                  <View style={styles.taskTypeBadge}>
                    <TaskIcon size={12} color={taskTypeColor} strokeWidth={2} />
                    <Text style={[styles.taskTypeText, { color: taskTypeColor }]}>
                      {taskType?.label || item.task_type}
                    </Text>
                  </View>
                );
              })()}
              {item.person && (
                <View style={styles.taskPersonBadge}>
                  <User size={12} color="#8e8e93" strokeWidth={2} />
                  <Text style={[styles.taskNotes, themedStyles.taskNotes]}>
                    {`${item.person.first_name} ${item.person.last_name || ""}`.trim()}
                  </Text>
                </View>
              )}
            </View>
            {item.due_at && (
              <View style={styles.taskDateRow}>
                <Clock size={12} color={isOverdue(item.due_at, item.completed_at) ? "#ef4444" : "#8e8e93"} strokeWidth={2} />
                <Text
                  style={[
                    styles.taskDate,
                    themedStyles.taskDate,
                    isOverdue(item.due_at, item.completed_at) && styles.taskDateOverdue,
                  ]}
                >
                  {formatDueDate(item.due_at)}
                </Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
        {!isLast && (
          <View style={[styles.taskSeparatorContainer, themedStyles.taskRow]}>
            <View style={[styles.taskSeparator, themedStyles.separator]} />
          </View>
        )}
      </View>
    );
  };

  const renderFilterCards = () => (
    <ScrollView
      style={[styles.cardsContainer, themedStyles.container]}
      contentContainerStyle={styles.cardsContent}
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={colors.tint} />
      }
    >
      {/* Search Bar */}
      <TouchableOpacity
        style={[styles.searchBar, themedStyles.searchBar]}
        onPress={startSearch}
        activeOpacity={0.7}
      >
        <Search size={18} color="#8e8e93" strokeWidth={2} />
        <Text style={styles.searchPlaceholder}>Search</Text>
      </TouchableOpacity>

      {/* Smart Filter Cards - 2x2 Grid */}
      <View style={styles.filterCardsGrid}>
        <View style={styles.filterCardsRow}>
          {/* Today Card - Blue */}
          <TouchableOpacity
            style={[styles.filterCard, { backgroundColor: isDark ? "rgba(59, 130, 246, 0.2)" : "rgba(59, 130, 246, 0.1)" }]}
            onPress={() => selectFilter("today")}
            activeOpacity={0.7}
          >
            <View style={[styles.filterCardIcon, { backgroundColor: "#3b82f6" }]}>
              <CalendarDays size={18} color="#fff" strokeWidth={2} />
            </View>
            <Text style={[styles.filterCardCount, { color: isDark ? "#fff" : "#000" }]}>{counts.today}</Text>
            <Text style={[styles.filterCardLabel, { color: "#8e8e93" }]}>Today</Text>
          </TouchableOpacity>

          {/* Scheduled Card - Red */}
          <TouchableOpacity
            style={[styles.filterCard, { backgroundColor: isDark ? "rgba(239, 68, 68, 0.2)" : "rgba(239, 68, 68, 0.1)" }]}
            onPress={() => selectFilter("scheduled")}
            activeOpacity={0.7}
          >
            <View style={[styles.filterCardIcon, { backgroundColor: "#ef4444" }]}>
              <Calendar size={18} color="#fff" strokeWidth={2} />
            </View>
            <Text style={[styles.filterCardCount, { color: isDark ? "#fff" : "#000" }]}>{counts.scheduled}</Text>
            <Text style={[styles.filterCardLabel, { color: "#8e8e93" }]}>Scheduled</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.filterCardsRow}>
          {/* All Card - Gray/Dark */}
          <TouchableOpacity
            style={[styles.filterCard, { backgroundColor: isDark ? "#2c2c2e" : "#e5e5ea" }]}
            onPress={() => selectFilter("all")}
            activeOpacity={0.7}
          >
            <View style={[styles.filterCardIcon, { backgroundColor: isDark ? "#636366" : "#8e8e93" }]}>
              <Inbox size={18} color="#fff" strokeWidth={2} />
            </View>
            <Text style={[styles.filterCardCount, { color: isDark ? "#fff" : "#000" }]}>{counts.all}</Text>
            <Text style={[styles.filterCardLabel, { color: "#8e8e93" }]}>All</Text>
          </TouchableOpacity>

          {/* Done Card - Green (filled) */}
          <TouchableOpacity
            style={[styles.filterCard, { backgroundColor: "#22c55e" }]}
            onPress={() => selectFilter("completed")}
            activeOpacity={0.7}
          >
            <View style={[styles.filterCardIcon, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
              <CheckCircle2 size={18} color="#fff" strokeWidth={2} />
            </View>
            <Text style={[styles.filterCardCount, { color: "#fff" }]}>{counts.completed}</Text>
            <Text style={[styles.filterCardLabel, { color: "rgba(255,255,255,0.8)" }]}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Overdue Alert */}
      {counts.overdue > 0 && (
        <TouchableOpacity
          style={[styles.overdueCard, { backgroundColor: isDark ? "rgba(249, 115, 22, 0.15)" : "rgba(249, 115, 22, 0.1)", borderColor: "rgba(249, 115, 22, 0.3)" }]}
          onPress={() => selectFilter("overdue")}
          activeOpacity={0.7}
        >
          <AlertCircle size={22} color="#f97316" strokeWidth={2} />
          <View style={styles.overdueContent}>
            <Text style={styles.overdueTitle}>{counts.overdue} Overdue</Text>
            <Text style={styles.overdueSubtitle}>Needs attention</Text>
          </View>
        </TouchableOpacity>
      )}

      {/* Task Types Section */}
      <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>TASK TYPES</Text>
      <View style={[styles.taskTypesCard, themedStyles.filterCard]}>
        {taskTypes.map((type, index) => {
          const count = typeCounts[type.type as keyof TaskTypeCounts];
          const isActive = taskTypeFilter === type.type;
          const isLast = index === taskTypes.length - 1;
          const TypeIcon = type.Icon;

          return (
            <View key={type.type}>
              <TouchableOpacity
                style={[
                  styles.taskTypeRow,
                  isActive && { backgroundColor: type.color },
                ]}
                onPress={() => selectTaskType(type.type as TaskTypeFilter)}
                activeOpacity={0.7}
              >
                <View style={styles.taskTypeLeft}>
                  <TypeIcon
                    size={16}
                    color={isActive ? "#fff" : type.color}
                    strokeWidth={2}
                  />
                  <Text style={[
                    styles.taskTypeName,
                    { color: isActive ? "#fff" : (isDark ? "#fff" : "#000") }
                  ]}>
                    {type.label}
                  </Text>
                </View>
                <Text style={[
                  styles.taskTypeCount,
                  { color: isActive ? "rgba(255,255,255,0.8)" : "#8e8e93" }
                ]}>
                  {count}
                </Text>
              </TouchableOpacity>
              {!isLast && !isActive && (
                <View style={styles.taskTypeSeparatorContainer}>
                  <View style={[styles.taskTypeSeparator, themedStyles.separator]} />
                </View>
              )}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );

  const renderSearchView = () => (
    <View style={[styles.listContainer, themedStyles.container]}>
      {/* Search Header */}
      <View style={styles.searchHeader}>
        <View style={[styles.searchBarActive, themedStyles.searchBar]}>
          <Search size={18} color="#8e8e93" strokeWidth={2} />
          <TextInput
            style={[styles.searchInput, themedStyles.searchInput]}
            placeholder="Search"
            placeholderTextColor="#8e8e93"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={18} color="#8e8e93" strokeWidth={2} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.cancelButton} onPress={cancelSearch}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
      </View>

      {/* Search Results */}
      {searchQuery.trim() ? (
        <FlatList
          data={searchResults}
          renderItem={({ item, index }) => renderTask({ item, index }, searchResults)}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.taskListContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={[styles.emptyText, themedStyles.emptyText]}>No results found</Text>
            </View>
          }
        />
      ) : (
        <View style={styles.searchPrompt}>
          <Text style={[styles.searchPromptText, themedStyles.emptyText]}>
            Search tasks by title, notes, or person
          </Text>
        </View>
      )}
    </View>
  );

  const renderTaskList = () => (
    <View style={[styles.listContainer, themedStyles.container]}>
      {/* Header */}
      <View style={styles.listHeader}>
        <TouchableOpacity style={styles.backButton} onPress={goBack}>
          <ChevronLeft size={22} color="#007aff" strokeWidth={2} />
          <Text style={styles.backText}>Lists</Text>
        </TouchableOpacity>
        <TouchableOpacity>
          <MoreHorizontal size={22} color="#007aff" strokeWidth={2} />
        </TouchableOpacity>
      </View>

      {/* Title */}
      <Text style={[styles.listTitle, { color: getFilterColor() }]}>
        {getFilterTitle()}
        {taskTypeFilter && (
          <Text style={styles.clearFilterText} onPress={() => setTaskTypeFilter(null)}>
            {" "}× Clear
          </Text>
        )}
      </Text>
      <Text style={[styles.listSubtitle, themedStyles.sectionTitle]}>
        {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
      </Text>

      {/* Task List */}
      <FlatList
        data={tasks}
        renderItem={({ item, index }) => renderTask({ item, index }, tasks, getFilterColor())}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.taskListContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={colors.tint} />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <CheckCircle2 size={48} color="#8e8e93" strokeWidth={1.5} style={{ opacity: 0.5 }} />
            <Text style={[styles.emptyText, themedStyles.emptyText]}>No tasks</Text>
            <Text style={[styles.emptySubtext, themedStyles.sectionTitle]}>
              {filter === "completed" ? "Completed tasks will appear here" : "Add a reminder to get started"}
            </Text>
          </View>
        }
        ListFooterComponent={
          filter !== "completed" ? (
            <TouchableOpacity
              style={styles.newReminderButton}
              onPress={() => setShowNewReminder(true)}
            >
              <PlusCircle size={22} color={getFilterColor()} strokeWidth={2} />
              <Text style={[styles.newReminderText, { color: getFilterColor() }]}>New Task</Text>
            </TouchableOpacity>
          ) : null
        }
      />
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, themedStyles.container]} edges={["top"]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.tint} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, themedStyles.container]} edges={["top"]}>
      {viewMode === "cards" && renderFilterCards()}
      {viewMode === "list" && renderTaskList()}
      {viewMode === "search" && renderSearchView()}

      {/* New Task Button on Cards View */}
      {viewMode === "cards" && (
        <TouchableOpacity
          style={styles.newReminderFab}
          onPress={() => setShowNewReminder(true)}
        >
          <PlusCircle size={22} color="#007aff" strokeWidth={2} />
          <Text style={[styles.newReminderText, themedStyles.newReminderText]}>New Task</Text>
        </TouchableOpacity>
      )}

      {/* New Task Modal */}
      <Modal
        visible={showNewReminder}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowNewReminder(false)}
      >
        <View style={[styles.modalContainer, themedStyles.modalBackground]}>
          {/* Modal Header */}
          <View style={[styles.modalHeader, themedStyles.modalHeader]}>
            <TouchableOpacity onPress={() => setShowNewReminder(false)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={[styles.modalHeaderTitle, themedStyles.modalTitle]}>New Task</Text>
            <TouchableOpacity
              onPress={handleNewReminder}
              disabled={!newTitle.trim() || isAddingTask}
            >
              <Text style={[styles.modalAdd, (!newTitle.trim() || isAddingTask) && styles.modalAddDisabled]}>
                {isAddingTask ? "Adding..." : "Add"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Modal Content */}
          <KeyboardAvoidingView
            style={styles.modalContent}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <View style={[styles.inputGroup, { borderColor: themedStyles.modalInput.borderColor }]}>
              <TextInput
                style={[styles.titleInput, themedStyles.modalInput]}
                placeholder="Title"
                placeholderTextColor="#8e8e93"
                value={newTitle}
                onChangeText={setNewTitle}
                autoFocus
              />
              <View style={[styles.inputSeparator, themedStyles.separator]} />
              <TextInput
                style={[styles.notesInput, themedStyles.modalInput]}
                placeholder="Notes"
                placeholderTextColor="#8e8e93"
                value={newNotes}
                onChangeText={setNewNotes}
                multiline
              />
            </View>

            {/* Details Row */}
            <TouchableOpacity style={[styles.detailsRow, themedStyles.filterCard]}>
              <Text style={[styles.detailsLabel, themedStyles.taskTitle]}>Details</Text>
              <ChevronRight size={18} color={isDark ? "#48484a" : "#c7c7cc"} strokeWidth={2} />
            </TouchableOpacity>

            {/* List Selector */}
            <TouchableOpacity style={[styles.listSelector, themedStyles.filterCard]}>
              <Text style={[styles.listSelectorLabel, themedStyles.taskTitle]}>List</Text>
              <View style={styles.listSelectorValue}>
                <View style={[styles.listSelectorIcon, { backgroundColor: "#a855f7" }]}>
                  <MessageSquare size={12} color="#fff" strokeWidth={2} />
                </View>
                <Text style={[styles.listSelectorName, themedStyles.taskNotes]}>Follow-ups</Text>
                <ChevronRight size={18} color={isDark ? "#48484a" : "#c7c7cc"} strokeWidth={2} />
              </View>
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000", // Default dark, overridden by themedStyles
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  // Cards View
  cardsContainer: {
    flex: 1,
  },
  cardsContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 80,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 16,
    gap: 8,
  },
  searchPlaceholder: {
    fontSize: 17,
    color: "#8e8e93",
  },
  // Search View
  searchHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  searchBarActive: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    padding: 0,
  },
  cancelButton: {
    paddingVertical: 4,
  },
  cancelText: {
    fontSize: 17,
    color: "#007aff",
  },
  searchPrompt: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 100,
  },
  searchPromptText: {
    fontSize: 15,
  },
  filterCardsGrid: {
    gap: 12,
    marginBottom: 16,
  },
  filterCardsRow: {
    flexDirection: "row",
    gap: 12,
  },
  filterCard: {
    flex: 1,
    padding: 14,
    borderRadius: 16,
    minHeight: 100,
  },
  filterCardIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  filterCardCount: {
    fontSize: 28,
    fontWeight: "700",
    marginBottom: 2,
  },
  filterCardLabel: {
    fontSize: 14,
    fontWeight: "500",
  },
  // Overdue Card
  overdueCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 20,
    gap: 12,
  },
  overdueContent: {
    flex: 1,
  },
  overdueTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#f97316",
  },
  overdueSubtitle: {
    fontSize: 13,
    color: "#fb923c",
    marginTop: 1,
  },
  // Section Title
  sectionTitle: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  // Task Types
  taskTypesCard: {
    borderRadius: 12,
    overflow: "hidden",
  },
  taskTypeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  taskTypeLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  taskTypeName: {
    fontSize: 16,
  },
  taskTypeCount: {
    fontSize: 16,
  },
  taskTypeSeparatorContainer: {
    paddingLeft: 40,
    paddingRight: 14,
  },
  taskTypeSeparator: {
    height: StyleSheet.hairlineWidth,
  },
  newReminderFab: {
    position: "absolute",
    bottom: 24,
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  newReminderText: {
    fontSize: 17,
    fontWeight: "500",
  },
  // List View
  listContainer: {
    flex: 1,
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  backText: {
    fontSize: 17,
    color: "#007aff",
  },
  listTitle: {
    fontSize: 34,
    fontWeight: "700",
    paddingHorizontal: 16,
    marginBottom: 4,
  },
  listSubtitle: {
    fontSize: 15,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  clearFilterText: {
    fontSize: 16,
    fontWeight: "400",
    color: "#8e8e93",
  },
  taskListContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  taskRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  taskRowFirst: {
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  taskRowLast: {
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  taskSeparatorContainer: {
    paddingLeft: 48,
    paddingRight: 14,
  },
  taskSeparator: {
    height: StyleSheet.hairlineWidth,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
    marginTop: 1,
  },
  checkboxChecked: {
    borderWidth: 0,
  },
  taskContent: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 17,
    lineHeight: 22,
  },
  taskTitleCompleted: {
    textDecorationLine: "line-through",
    opacity: 0.5,
  },
  taskMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  taskTypeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  taskTypeText: {
    fontSize: 13,
    fontWeight: "500",
  },
  taskPersonBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  taskNotes: {
    fontSize: 13,
  },
  taskDateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  taskDate: {
    fontSize: 13,
  },
  taskDateOverdue: {
    color: "#ef4444",
  },
  newReminderButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 4,
    marginTop: 8,
  },
  emptyState: {
    padding: 40,
    alignItems: "center",
    gap: 8,
  },
  emptyText: {
    fontSize: 17,
    fontWeight: "500",
  },
  emptySubtext: {
    fontSize: 14,
    textAlign: "center",
  },
  // Modal
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#38383a",
  },
  modalCancel: {
    fontSize: 17,
    color: "#007aff",
  },
  modalHeaderTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  modalAdd: {
    fontSize: 17,
    fontWeight: "600",
    color: "#007aff",
  },
  modalAddDisabled: {
    color: "#8e8e93",
  },
  modalContent: {
    padding: 16,
    gap: 12,
  },
  inputGroup: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  titleInput: {
    fontSize: 17,
    padding: 14,
  },
  inputSeparator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 14,
  },
  notesInput: {
    fontSize: 17,
    padding: 14,
    minHeight: 88,
    textAlignVertical: "top",
  },
  detailsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
  },
  detailsLabel: {
    fontSize: 17,
  },
  listSelector: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
  },
  listSelectorLabel: {
    fontSize: 17,
  },
  listSelectorValue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  listSelectorIcon: {
    width: 22,
    height: 22,
    borderRadius: 5,
    justifyContent: "center",
    alignItems: "center",
  },
  listSelectorName: {
    fontSize: 17,
  },
});
