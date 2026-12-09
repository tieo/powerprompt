use typst_syntax::{parse, LinkedNode, SyntaxKind, SyntaxNode};
fn walk(n: &SyntaxNode, depth: usize) {
    let pad = "  ".repeat(depth);
    match n.kind() {
        SyntaxKind::FuncCall => {
            let callee = n.children().next().map(|c| c.full_text().to_string()).unwrap_or_default();
            let mut look = String::new();
            for c in n.children().filter(|c| c.kind() == SyntaxKind::Args) {
                for a in c.children().filter(|a| a.kind() == SyntaxKind::Named) {
                    let t = a.full_text().to_string();
                    if t.starts_with("look") { look = t; }
                }
            }
            println!("{pad}{callee} {look}");
            for c in n.children() { walk(c, depth + 1); }
            return;
        }
        SyntaxKind::Text | SyntaxKind::Raw => {
            let t = n.full_text().to_string();
            if !t.trim().is_empty() { println!("{pad}TEXT {:?}", t.chars().take(50).collect::<String>()); }
            return;
        }
        _ => {}
    }
    for c in n.children() { walk(c, depth); }
}
// Prints each error node with the line it starts on.
fn print_errors(n: &LinkedNode, src: &str) {
    if n.kind() == SyntaxKind::Error {
        let line = src[..n.offset()].matches('\n').count() + 1;
        for e in n.get().errors_and_warnings().0 {
            println!("  line {line}: {}", e.message);
        }
        return;
    }
    for c in n.children() {
        print_errors(&c, src);
    }
}

// One file: its error count and the call tree. Several files: one line per file with its error count and
// each error's message and position. Exits 1 when any file has an error.
fn main() {
    let files: Vec<String> = std::env::args().skip(1).collect();
    let mut failed = false;
    for file in &files {
        let src = std::fs::read_to_string(file).unwrap();
        let root = parse(&src);
        let errors = root.errors_and_warnings().0;
        failed |= !errors.is_empty();
        if files.len() == 1 {
            println!("errors: {}", errors.len());
            walk(&root, 0);
            continue;
        }
        println!("{file}: errors: {}", errors.len());
        print_errors(&LinkedNode::new(&root), &src);
    }
    if failed { std::process::exit(1); }
}
