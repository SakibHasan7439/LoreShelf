import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Check, ChevronDown } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { BookCover } from "@/components/BookCover";
import { LibraryFeedback } from "@/components/library/LibraryFeedback";
import { ShelfMark } from "@/components/shelves/ShelfMark";
import { AppText } from "@/components/ui/AppText";
import { PressableScale } from "@/components/ui/PressableScale";
import { Screen } from "@/components/ui/Screen";
import {
  findGenreShelf,
  genreShelves,
  type GenreShelfId,
} from "@/data/shelves";
import {
  buildCatalogBookUpdate,
  validateCatalogBookEdit,
} from "@/services/books/catalogBookEdit";
import {
  CoverUploadError,
  uploadBookCover,
} from "@/services/uploads/coverUpload";
import { useLibraryStore } from "@/store/library";
import { colors, radius, spacing } from "@/theme";

export default function EditBookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const book = useLibraryStore((state) =>
    state.books.find((item) => item.id === id),
  );
  const isLoadingLibrary = useLibraryStore((state) => state.isLoading);
  const hasLoadedLibrary = useLibraryStore((state) => state.hasLoaded);
  const libraryError = useLibraryStore((state) => state.error);
  const loadLibrary = useLibraryStore((state) => state.loadLibrary);
  const dismissLibraryError = useLibraryStore((state) => state.dismissError);
  const [title, setTitle] = useState(book?.title ?? "");
  const [authors, setAuthors] = useState(
    book?.authors?.join("\n") ?? book?.author ?? "",
  );
  const [publisher, setPublisher] = useState(book?.publisher ?? "");
  const [description, setDescription] = useState(book?.description ?? "");
  const [isbn, setIsbn] = useState(
    book?.isbn13 ?? book?.isbn10 ?? book?.isbn ?? "",
  );
  const [publicationDate, setPublicationDate] = useState(
    book?.publicationDate ??
      (book?.publishedYear ? String(book.publishedYear) : ""),
  );
  const [pageCount, setPageCount] = useState(
    book?.pageCount === undefined ? "" : String(book.pageCount),
  );
  const [genreId, setGenreId] = useState<GenreShelfId | null>(
    findGenreShelf(book?.genre)?.id ?? null,
  );
  const [genrePickerVisible, setGenrePickerVisible] = useState(false);
  const [coverAsset, setCoverAsset] =
    useState<ImagePicker.ImagePickerAsset | null>(null);
  const [isSavingCover, setIsSavingCover] = useState(false);
  const [isSavingCatalog, setIsSavingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const initializedBookId = useRef<string | null>(null);
  const updateCustomCover = useLibraryStore((state) => state.updateCustomCover);
  const updateGenre = useLibraryStore((state) => state.updateGenre);
  const updateCatalogBook = useLibraryStore((state) => state.updateCatalogBook);
  const selectedGenre = genreShelves.find((shelf) => shelf.id === genreId);

  useEffect(() => {
    if (!book || initializedBookId.current === book.id) return;
    initializedBookId.current = book.id;
    setTitle(book.title);
    setAuthors(book.authors?.join("\n") ?? book.author);
    setPublisher(book.publisher ?? "");
    setDescription(book.description ?? "");
    setIsbn(book.isbn13 ?? book.isbn10 ?? book.isbn ?? "");
    setPublicationDate(
      book.publicationDate ??
        (book.publishedYear ? String(book.publishedYear) : ""),
    );
    setPageCount(book.pageCount === undefined ? "" : String(book.pageCount));
    setGenreId(findGenreShelf(book.genre)?.id ?? null);
  }, [book]);

  const handlePickCover = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [2, 3],
        quality: 0.85,
      });

      if (!result.canceled && result.assets.length > 0) {
        setCoverAsset(result.assets[0]);
      }
    } catch (error) {
      Alert.alert(
        "Could not open photos",
        error instanceof Error
          ? error.message
          : "Please try selecting an image again.",
      );
    }
  };

  const handleSaveCover = async () => {
    const bookId = book?.id;
    if (!bookId || !coverAsset || isSavingCover || isSavingCatalog) return;

    setIsSavingCover(true);
    try {
      const coverUrl = await uploadBookCover(coverAsset);
      const saved = await updateCustomCover(bookId, coverUrl);
      if (!saved) {
        Alert.alert(
          "Cover not saved",
          useLibraryStore.getState().error ??
            "Your cover could not be saved. Please try again.",
        );
        return;
      }

      setCoverAsset(null);
      Alert.alert("Cover updated", "Your personal cover image has been saved.");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "The cover could not be saved. Please try again.";
      const diagnostic =
        error instanceof CoverUploadError
          ? `\n\n${error.diagnosticDetails}`
          : "";
      Alert.alert("Cover not saved", `${message}${diagnostic}`);
    } finally {
      setIsSavingCover(false);
    }
  };

  const handleSaveCatalog = async () => {
    if (!book || isSavingCatalog || isSavingCover) return;
    setCatalogError(null);
    const draft = {
      title,
      authors,
      publisher,
      isbn,
      publicationDate,
      pageCount,
      description,
    };
    const validationError = validateCatalogBookEdit(draft);
    if (validationError) {
      setCatalogError(validationError);
      return;
    }

    const updates = buildCatalogBookUpdate(book, draft);
    const originalGenre =
      findGenreShelf(book.genre)?.name ?? book.genre?.trim() ?? null;
    const genreChanged = (selectedGenre?.name ?? null) !== originalGenre;
    if (Object.keys(updates).length === 0 && !genreChanged) {
      Alert.alert(
        "No changes to save",
        "Update at least one catalog detail before saving.",
      );
      return;
    }
    if (Object.keys(updates).length > 0 && !book.bookId) {
      setCatalogError(
        "This library entry is missing its catalog book ID and cannot be edited.",
      );
      return;
    }

    setIsSavingCatalog(true);
    dismissLibraryError();
    try {
      const catalogSaved =
        Object.keys(updates).length === 0
          ? true
          : await updateCatalogBook(book.bookId!, updates);
      const genreSaved = !genreChanged
        ? true
        : await updateGenre(book.id, selectedGenre?.name ?? null);
      if (!catalogSaved || !genreSaved) {
        const message =
          useLibraryStore.getState().error ??
          "The catalog book could not be updated. Please try again.";
        setCatalogError(message);
        dismissLibraryError();
        return;
      }

      Alert.alert(
        "Book updated",
        "The shared catalog details have been saved.",
        [{ text: "Back to book", onPress: () => router.back() }],
      );
    } finally {
      setIsSavingCatalog(false);
    }
  };

  if (!book) {
    return (
      <Screen>
        {!hasLoadedLibrary ? (
          <LibraryFeedback
            loading={isLoadingLibrary || !libraryError}
            message={libraryError}
            onRetry={
              libraryError
                ? () => {
                    void loadLibrary();
                  }
                : undefined
            }
          />
        ) : (
          <>
            {libraryError ? (
              <LibraryFeedback
                message={libraryError}
                onDismiss={dismissLibraryError}
              />
            ) : null}
            <AppText variant="screenTitle">Book not found</AppText>
            <PressableScale onPress={() => router.back()} style={styles.back}>
              <ArrowLeft size={17} color={colors.gold[300]} />
              <AppText variant="meta" color="gold">
                Go back
              </AppText>
            </PressableScale>
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <PressableScale
        onPress={() => router.back()}
        style={styles.back}
        accessibilityRole="button"
        accessibilityLabel="Cancel editing"
      >
        <ArrowLeft size={17} color={colors.gold[300]} />
        <AppText variant="meta" color="gold">
          Back to book
        </AppText>
      </PressableScale>
      <AppText variant="label" color="gold" style={styles.eyebrow}>
        SHARED CATALOG EDITION
      </AppText>
      <AppText variant="screenTitle" style={styles.heading}>
        Edit book details
      </AppText>
      <AppText variant="body" color="secondary" style={styles.subtitle}>
        Update shared details for this edition.
      </AppText>
      <View style={styles.catalogNotice}>
        <AppText variant="caption" color="secondary">
          Catalog changes are shared. Your notes, reading progress, and personal
          cover stay yours.
        </AppText>
      </View>
      {catalogError ? (
        <View style={styles.errorNotice} accessibilityRole="alert">
          <AppText variant="caption" color="danger">
            {catalogError}
          </AppText>
        </View>
      ) : null}

      <View style={styles.coverSection}>
        <AppText variant="label" color="gold">
          BOOK COVER
        </AppText>
        <View style={styles.coverRow}>
          <BookCover
            book={coverAsset ? { ...book, coverUrl: coverAsset.uri } : book}
            width={84}
            height={126}
          />
          <View style={styles.coverActions}>
            <AppText variant="caption" color="secondary">
              Choose a personal cover image for this book.
            </AppText>
            <PressableScale
              onPress={() => {
                void handlePickCover();
              }}
              disabled={isSavingCatalog}
              style={styles.coverButton}
              accessibilityRole="button"
              accessibilityLabel="Choose a book cover image"
            >
              <AppText variant="meta" color="gold">
                {coverAsset ? "Change image" : "Choose image"}
              </AppText>
            </PressableScale>
            {coverAsset ? (
              <>
                <PressableScale
                  onPress={() => setCoverAsset(null)}
                  disabled={isSavingCover || isSavingCatalog}
                  style={styles.cancelCover}
                  accessibilityRole="button"
                  accessibilityLabel="Discard selected cover image"
                >
                  <AppText variant="meta" color="secondary">
                    Discard selection
                  </AppText>
                </PressableScale>
                <PressableScale
                  onPress={() => {
                    void handleSaveCover();
                  }}
                  disabled={isSavingCover || isSavingCatalog}
                  style={styles.saveCover}
                  accessibilityRole="button"
                  accessibilityLabel="Save book cover image"
                >
                  {isSavingCover ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.text.inverse}
                    />
                  ) : (
                    <AppText variant="button" color="inverse">
                      Save cover
                    </AppText>
                  )}
                </PressableScale>
              </>
            ) : null}
          </View>
        </View>
      </View>

      <Field
        label="TITLE *"
        value={title}
        onChangeText={(value) => {
          setTitle(value);
          setCatalogError(null);
        }}
        placeholder="Book title"
        editable={!isSavingCatalog}
      />
      <Field
        label="AUTHORS * (one per line)"
        value={authors}
        onChangeText={(value) => {
          setAuthors(value);
          setCatalogError(null);
        }}
        placeholder="Add one author per line"
        multiline
        editable={!isSavingCatalog}
      />
      <Field
        label="PUBLISHER"
        value={publisher}
        onChangeText={(value) => {
          setPublisher(value);
          setCatalogError(null);
        }}
        placeholder="Publisher"
        editable={!isSavingCatalog}
      />
      <View style={styles.field}>
        <AppText variant="label" color="gold">
          GENRE
        </AppText>
        <PressableScale
          onPress={() => setGenrePickerVisible(true)}
          disabled={isSavingCatalog}
          style={styles.genreSelect}
          accessibilityRole="button"
          accessibilityLabel={
            selectedGenre ? `Genre: ${selectedGenre.name}` : "Choose a genre"
          }
          accessibilityState={{
            expanded: genrePickerVisible,
            disabled: isSavingCatalog,
          }}
        >
          <AppText variant="body" color={selectedGenre ? "primary" : "muted"}>
            {selectedGenre?.name ?? "Choose a genre"}
          </AppText>
          <ChevronDown size={18} color={colors.text.muted} />
        </PressableScale>
      </View>
      <Field
        label="ISBN"
        value={isbn}
        onChangeText={(value) => {
          setIsbn(value);
          setCatalogError(null);
        }}
        placeholder="ISBN"
        editable={!isSavingCatalog}
      />
      <Field
        label="PUBLICATION DATE OR YEAR"
        value={publicationDate}
        onChangeText={(value) => {
          setPublicationDate(value);
          setCatalogError(null);
        }}
        placeholder="YYYY-MM-DD or YYYY"
        editable={!isSavingCatalog}
      />
      <Field
        label="PAGE COUNT"
        value={pageCount}
        onChangeText={(value) => {
          setPageCount(value);
          setCatalogError(null);
        }}
        placeholder="Leave blank if unknown"
        keyboardType="number-pad"
        editable={!isSavingCatalog}
      />
      <Field
        label="DESCRIPTION"
        value={description}
        onChangeText={(value) => {
          setDescription(value);
          setCatalogError(null);
        }}
        placeholder="A short description"
        multiline
        editable={!isSavingCatalog}
      />

      <View style={styles.footer}>
        <PressableScale
          onPress={() => router.back()}
          style={styles.cancel}
          accessibilityRole="button"
          accessibilityLabel="Cancel book changes"
        >
          <AppText variant="meta" color="secondary">
            Cancel
          </AppText>
        </PressableScale>
        <PressableScale
          onPress={() => {
            void handleSaveCatalog();
          }}
          disabled={isSavingCatalog || isSavingCover}
          style={styles.save}
          accessibilityRole="button"
          accessibilityLabel="Save catalog book changes"
          accessibilityState={{
            disabled: isSavingCatalog || isSavingCover,
            busy: isSavingCatalog || isSavingCover,
          }}
        >
          <View style={styles.saveInner}>
            {isSavingCatalog ? (
              <ActivityIndicator size="small" color={colors.text.inverse} />
            ) : (
              <Check size={17} color={colors.text.inverse} />
            )}
            <AppText variant="button" color="inverse">
              {isSavingCatalog ? "Saving…" : "Save changes"}
            </AppText>
          </View>
        </PressableScale>
      </View>

      <Modal
        visible={genrePickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setGenrePickerVisible(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            onPress={() => setGenrePickerVisible(false)}
            style={styles.scrim}
            accessibilityRole="button"
            accessibilityLabel="Close genre picker"
          />
          <View style={styles.genreSheet}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderCopy}>
                <AppText variant="sectionTitle">Choose a genre</AppText>
                <AppText variant="caption" color="secondary">
                  This will update your personal shelf category.
                </AppText>
              </View>
              <PressableScale
                onPress={() => setGenrePickerVisible(false)}
                style={styles.modalClose}
                accessibilityRole="button"
                accessibilityLabel="Close genre picker"
              >
                <ChevronDown size={19} color={colors.text.secondary} />
              </PressableScale>
            </View>
            <ScrollView
              style={styles.genreScroll}
              contentContainerStyle={styles.genreOptions}
              showsVerticalScrollIndicator
            >
              {genreShelves.map((shelf) => {
                const selected = genreId === shelf.id;
                return (
                  <PressableScale
                    key={shelf.id}
                    onPress={() => {
                      setGenreId(shelf.id);
                      setCatalogError(null);
                      setGenrePickerVisible(false);
                    }}
                    scaleTo={0.98}
                    accessibilityRole="button"
                    accessibilityLabel={`${shelf.name}: ${shelf.tagline}`}
                    accessibilityState={{ selected }}
                  >
                    <View
                      style={[
                        styles.genreOption,
                        selected && styles.genreOptionSelected,
                      ]}
                    >
                      <ShelfMark shelf={shelf} size={16} />
                      <View style={styles.genreOptionCopy}>
                        <AppText
                          variant="meta"
                          color={selected ? "goldSoft" : "primary"}
                        >
                          {shelf.name}
                        </AppText>
                        <AppText variant="caption" color="muted">
                          {shelf.tagline}
                        </AppText>
                      </View>
                      {selected ? (
                        <Check size={17} color={colors.gold[300]} />
                      ) : null}
                    </View>
                  </PressableScale>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType,
  editable = true,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: "default" | "number-pad";
  editable?: boolean;
}) {
  return (
    <View style={styles.field}>
      <AppText variant="label" color="gold">
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.text.muted}
        multiline={multiline}
        keyboardType={keyboardType}
        editable={editable}
        textAlignVertical={multiline ? "top" : "center"}
        style={[styles.input, multiline && styles.textarea]}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  eyebrow: { marginBottom: spacing.xs },
  heading: {},
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.md },
  catalogNotice: {
    padding: spacing.md,
    marginTop: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line.soft,
    backgroundColor: colors.background.raised,
  },
  errorNotice: {
    padding: spacing.md,
    marginTop: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.state.danger,
    backgroundColor: colors.background.raised,
  },
  coverSection: { gap: spacing.md, marginTop: spacing.lg },
  coverRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  coverActions: {
    flex: 1,
    alignItems: "flex-start",
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  coverButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line.soft,
    backgroundColor: colors.background.raised,
  },
  cancelCover: { paddingVertical: spacing.xs },
  saveCover: {
    minHeight: 44,
    minWidth: 132,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.gold[400],
  },
  field: { gap: spacing.xs, marginTop: spacing.md },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line.soft,
    backgroundColor: colors.background.raised,
    color: colors.text.primary,
    fontFamily: "Inter-Regular",
    fontSize: 14,
  },
  textarea: { minHeight: 100, paddingTop: spacing.md },
  genreSelect: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line.soft,
    backgroundColor: colors.background.raised,
  },
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(4,7,5,0.72)" },
  genreSheet: {
    maxHeight: "80%",
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.line.soft,
    backgroundColor: colors.background.deep,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  sheetHeaderCopy: { flex: 1, gap: spacing.xs },
  modalClose: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line.soft,
    backgroundColor: colors.background.raised,
  },
  genreScroll: { flexGrow: 0 },
  genreOptions: { gap: spacing.sm },
  genreOption: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line.soft,
    backgroundColor: colors.background.raised,
  },
  genreOptionSelected: {
    borderColor: "rgba(198,166,107,0.48)",
    backgroundColor: "rgba(198,166,107,0.08)",
  },
  genreOptionCopy: { flex: 1, gap: 2 },
  footer: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  cancel: {
    minHeight: 50,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line.soft,
  },
  save: {
    flex: 1,
    minHeight: 50,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.md,
    backgroundColor: colors.gold[400],
  },
  saveInner: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
