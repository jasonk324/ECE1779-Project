export function NavBar_Template({ pages, pageIndex, setPageIndex }) {
    return (
        <nav className="nav" aria-label="Pages">
            {pages.map(({ label }, index) => (
                <button
                    key={label}
                    type="button"
                    aria-pressed={index === pageIndex}
                    onClick={() => setPageIndex(index)}
                >
                    {label}
                </button>
            ))}
        </nav>
    );
}
