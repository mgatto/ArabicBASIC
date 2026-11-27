package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/**
 * The user guide's keyword index has to list every keyword the lexer knows. A keyword added to
 * {@code ArabicBASICLexer.g4} without a line in {@code docs/user/src/reference/index.md} fails here,
 * which is the reminder that the guide changes with the language (see AGENTS.md).
 */
class DocsKeywordCoverageTest {

  private static final Path ROOT = Paths.get(System.getProperty("user.dir"));

  /** A rule such as {@code PRINT_KW: 'اطبع';}: one name, one literal. */
  private static final Pattern LITERAL_RULE = Pattern.compile("^[A-Z][A-Z0-9_]*:\\s*'([^']+)';", Pattern.MULTILINE);

  private static final Pattern ARABIC = Pattern.compile("[\\u0600-\\u06FF]");
  private static final Pattern LATIN_WORD = Pattern.compile("[A-Z]{2,}");

  /** The words of the language: Arabic keywords, and the upper-case Latin names (MOD, LEN, …). */
  static List<String> keywords(String lexer) {
    List<String> words = new ArrayList<>();
    Matcher rule = LITERAL_RULE.matcher(lexer);
    while (rule.find()) {
      String literal = rule.group(1);
      if (ARABIC.matcher(literal).find() || LATIN_WORD.matcher(literal).matches()) {
        words.add(literal);
      }
    }
    return words;
  }

  @Test
  void the_lexer_is_read_correctly() throws IOException {
    List<String> words = keywords(read("src/main/antlr4/ArabicBASICLexer.g4"));

    // a few from each kind, so a broken pattern cannot make this test pass by finding nothing
    assertTrue(words.containsAll(List.of("صار", "اطبع", "ختام اذا", "وإلا اذا", "MOD", "LEN", "صحيح")), words.toString());
    assertTrue(words.size() > 40, words.toString());
  }

  @Test
  void every_keyword_of_the_lexer_is_in_the_keyword_index() throws IOException {
    String index = read("docs/user/src/reference/index.md");
    List<String> missing = new ArrayList<>();
    for (String keyword : keywords(read("src/main/antlr4/ArabicBASICLexer.g4"))) {
      if (!index.contains("`" + keyword + "`")) {
        missing.add(keyword);
      }
    }
    assertTrue(
        missing.isEmpty(),
        () -> "add these to docs/user/src/reference/index.md (and their reference page): " + missing);
  }

  @Test
  void the_predicate_and_next_words_are_in_the_index_too() throws IOException {
    // these two are built from pieces in the lexer, so the rule above cannot see them
    String index = read("docs/user/src/reference/index.md");

    for (String word : List.of("التالي", "التالية", "فارغ؟", "فارغة؟")) {
      assertTrue(index.contains("`" + word + "`"), word);
    }
    assertFalse(index.isBlank());
  }

  private static String read(String relative) throws IOException {
    return Files.readString(ROOT.resolve(relative), StandardCharsets.UTF_8);
  }
}
