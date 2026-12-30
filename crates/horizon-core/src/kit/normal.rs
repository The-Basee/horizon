//! Comparing names the way people type them.

/// The words of a text in lower case, without accents or symbols: `Load-Balancer` gives `load` and `balancer`.
pub fn words(text: &str) -> Vec<String> {
    // the two names that only a symbol tells apart from `C`
    let text = spelled(&text.to_lowercase(), "c++", "cpp");
    let text: String = spelled(&text, "c#", "csharp")
        .chars()
        .filter(|letter| !is_mark(*letter))
        .map(without_accent)
        .collect();
    text.split(|letter: char| !letter.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_owned)
        .collect()
}

/// Writes a name in letters, but not at the end of another word: `topic#` is not `topicsharp`.
fn spelled(text: &str, name: &str, letters: &str) -> String {
    text.split_inclusive(name)
        .flat_map(|part| match part.strip_suffix(name) {
            Some(start) if !start.ends_with(char::is_alphanumeric) => [start, letters],
            _ => [part, ""],
        })
        .collect()
}

/// The words in one piece, so that `Next.js`, `next js` and `NEXTJS` are the same text.
pub fn normal(text: &str) -> String {
    words(text).concat()
}

/// An accent or a vowel sign written as its own character, after its letter.
fn is_mark(letter: char) -> bool {
    matches!(letter, '\u{300}'..='\u{36f}' | '\u{64b}'..='\u{65f}' | '\u{670}')
}

/// shortcut: the accented letters of European languages only, use a Unicode crate when a name needs another one
fn without_accent(letter: char) -> char {
    match letter {
        'à'..='å' | 'ā' | 'ă' | 'ą' => 'a',
        'ç' | 'ć' | 'ĉ' | 'ċ' | 'č' => 'c',
        'ď' | 'đ' => 'd',
        'è'..='ë' | 'ē' | 'ĕ' | 'ė' | 'ę' | 'ě' => 'e',
        'ĝ' | 'ğ' | 'ġ' | 'ģ' => 'g',
        'ĥ' | 'ħ' => 'h',
        'ì'..='ï' | 'ĩ' | 'ī' | 'ĭ' | 'į' | 'ı' => 'i',
        'ĵ' => 'j',
        'ķ' => 'k',
        'ĺ' | 'ļ' | 'ľ' | 'ŀ' | 'ł' => 'l',
        'ñ' | 'ń' | 'ņ' | 'ň' => 'n',
        'ò'..='ö' | 'ø' | 'ō' | 'ŏ' | 'ő' => 'o',
        'ŕ' | 'ŗ' | 'ř' => 'r',
        'ś' | 'ŝ' | 'ş' | 'š' | 'ș' => 's',
        'ţ' | 'ť' | 'ŧ' | 'ț' => 't',
        'ù'..='ü' | 'ũ' | 'ū' | 'ŭ' | 'ů' | 'ű' | 'ų' => 'u',
        'ŵ' => 'w',
        'ý' | 'ÿ' | 'ŷ' => 'y',
        'ź' | 'ż' | 'ž' => 'z',
        other => other,
    }
}

/// How many typing errors are between two texts: a letter added, missing, wrong, or swapped with the next one.
/// `None` above `most`.
pub fn typing_errors(a: &[char], b: &[char], most: usize) -> Option<usize> {
    if a.len().abs_diff(b.len()) > most {
        return None;
    }
    // `row[j]`: the errors between the first `i` letters of `a` and the first `j` of `b`. Two starts whose lengths
    // differ by more than `most` have too many: only the others are calculated
    let too_many = most + 1;
    let mut before_last = vec![too_many; b.len() + 1];
    let mut last: Vec<usize> = (0..=b.len()).collect();
    let mut row = before_last.clone();
    for i in 1..=a.len() {
        let first = i.saturating_sub(most).max(1);
        row[first - 1] = if first == 1 { i } else { too_many };
        let mut fewest = row[first - 1];
        for j in first..=(i + most).min(b.len()) {
            let above = if j < i + most { last[j] } else { too_many };
            let mut errors = (last[j - 1] + usize::from(a[i - 1] != b[j - 1]))
                .min(above + 1)
                .min(row[j - 1] + 1);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                errors = errors.min(before_last[j - 2] + 1);
            }
            row[j] = errors;
            fewest = fewest.min(errors);
        }
        if fewest > most {
            return None;
        }
        std::mem::swap(&mut before_last, &mut last);
        std::mem::swap(&mut last, &mut row);
    }
    last.last().copied().filter(|errors| *errors <= most)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normal_forms() {
        for (text, expected) in [
            ("Next.js", "nextjs"),
            ("next js", "nextjs"),
            ("NEXT-JS", "nextjs"),
            ("C++", "cpp"),
            ("C#", "csharp"),
            ("C", "c"),
            ("Visual C++/C#", "visualcppcsharp"),
            ("topic#", "topic"),
            ("Topic++", "topic"),
            ("Café", "cafe"),
            ("Cafe\u{301}", "cafe"),
            ("Łódź", "lodz"),
            ("İstanbul", "istanbul"),
            ("aws:amazon-s3", "awsamazons3"),
            ("قاعدة بيانات", "قاعدةبيانات"),
            ("مُحَمَّد", "محمد"),
            ("数据库 2", "数据库2"),
            ("++", ""),
            (" ", ""),
        ] {
            assert_eq!(normal(text), expected, "{text}");
        }
        assert_eq!(words("Load-Balancer (L7)"), ["load", "balancer", "l7"]);
    }

    fn errors(a: &str, b: &str, most: usize) -> Option<usize> {
        let letters = |text: &str| text.chars().collect::<Vec<_>>();
        typing_errors(&letters(a), &letters(b), most)
    }

    /// The same count, written the slow and obvious way.
    fn simple(a: &[char], b: &[char]) -> usize {
        let (Some((x, a_rest)), Some((y, b_rest))) = (a.split_first(), b.split_first()) else {
            return a.len() + b.len();
        };
        let mut errors = (simple(a_rest, b_rest) + usize::from(x != y))
            .min(simple(a_rest, b) + 1)
            .min(simple(a, b_rest) + 1);
        if a.len() > 1 && b.len() > 1 && a[0] == b[1] && a[1] == b[0] {
            errors = errors.min(simple(&a[2..], &b[2..]) + 1);
        }
        errors
    }

    proptest::proptest! {
        #[test]
        fn counting_only_near_the_middle_changes_nothing(a in "[abc]{0,6}", b in "[abc]{0,6}", most in 1usize..3) {
            let letters = |text: &str| text.chars().collect::<Vec<_>>();
            let expected = Some(simple(&letters(&a), &letters(&b))).filter(|errors| *errors <= most);
            proptest::prop_assert_eq!(errors(&a, &b, most), expected);
        }
    }

    #[test]
    fn typing_errors_are_counted() {
        for (a, b, expected) in [
            ("redis", "redis", Some(0)),
            ("redi", "redis", Some(1)),
            ("rediss", "redis", Some(1)),
            ("radis", "redis", Some(1)),
            ("rdeis", "redis", Some(1)),
            ("rdeiss", "redis", Some(2)),
            ("rust", "redis", None),
            ("", "redis", None),
            ("قاعده", "قاعدة", Some(1)),
        ] {
            assert_eq!(errors(a, b, 2), expected, "{a} {b}");
            assert_eq!(errors(b, a, 2), expected, "{b} {a}");
        }
        assert_eq!(errors("rdeiss", "redis", 1), None);
    }
}
