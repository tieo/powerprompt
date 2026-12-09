use typst_syntax::{parse, SyntaxKind, SyntaxNode};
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
fn main() {
    let src = std::fs::read_to_string(std::env::args().nth(1).unwrap()).unwrap();
    let root = parse(&src);
    println!("errors: {}", root.errors_and_warnings().0.len());
    walk(&root, 0);
}
