import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	ChevronsUpDown,
	Highlighter,
	Library,
	LogOut,
	Menu,
	Plus,
	Repeat2,
} from "lucide-react";
import { useState } from "react";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetTitle,
	SheetTrigger,
} from "@/components/ui/sheet";
import { signOut } from "@/functions/auth";
import type { CurrentUser } from "@/lib/types";

const NAV_ITEMS = [
	{ to: "/", label: "Library", icon: Library },
	{ to: "/review", label: "Review", icon: Repeat2 },
	{ to: "/vocabulary", label: "Vocabulary", icon: Highlighter },
] as const;

function Avatar({ user }: { user: CurrentUser }) {
	if (user.avatarUrl) {
		return (
			<img
				src={user.avatarUrl}
				alt=""
				referrerPolicy="no-referrer"
				className="size-6 shrink-0 rounded-full bg-muted object-cover"
			/>
		);
	}
	return (
		<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[12px] leading-none font-medium text-background">
			{user.name.charAt(0).toUpperCase()}
		</span>
	);
}

function Navigation({
	user,
	dueCount,
	onNavigate,
}: {
	user: CurrentUser;
	dueCount: number;
	onNavigate?: () => void;
}) {
	const queryClient = useQueryClient();
	const signOutFn = useServerFn(signOut);
	const pathname = useLocation({ select: (location) => location.pathname });
	const isActive = (to: string) =>
		to === "/"
			? pathname === "/" || pathname.startsWith("/passages")
			: pathname.startsWith(to);

	const handleSignOut = async () => {
		await signOutFn();
		queryClient.clear();
		// A full reload drops every cached piece of the previous user's data.
		window.location.assign("/login");
	};

	return (
		<div className="flex h-full flex-col gap-6 p-4">
			<Link
				to="/"
				onClick={onNavigate}
				className="flex h-9 items-center rounded-md px-2 focus-visible:outline-2"
			>
				<Wordmark />
			</Link>

			<Button
				asChild
				variant="outline"
				className="h-9 justify-start gap-2 px-2"
			>
				<Link to="/passages/new" onClick={onNavigate}>
					<Plus strokeWidth={1.5} />
					New passage
				</Link>
			</Button>

			<nav aria-label="Main" className="flex flex-col gap-0.5">
				{NAV_ITEMS.map((item) => (
					<Link
						key={item.to}
						to={item.to}
						onClick={onNavigate}
						data-active={isActive(item.to)}
						aria-current={isActive(item.to) ? "page" : undefined}
						className="group flex h-9 items-center gap-2 rounded-md px-2 text-[14px] text-subtle transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 data-[active=true]:bg-card data-[active=true]:font-medium data-[active=true]:text-foreground data-[active=true]:shadow-slip"
					>
						<item.icon
							className="size-4 shrink-0 text-muted-foreground group-data-[active=true]:text-foreground"
							strokeWidth={1.5}
						/>
						<span className="flex-1">{item.label}</span>
						{item.to === "/review" && dueCount > 0 && (
							<span className="text-[13px] text-muted-foreground tabular-nums">
								{dueCount}
							</span>
						)}
					</Link>
				))}
			</nav>

			<div className="mt-auto">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<button
							type="button"
							className="flex h-10 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-[14px] text-foreground transition-colors duration-150 hover:bg-foreground/5 focus-visible:outline-2"
						>
							<Avatar user={user} />
							<span className="flex-1 truncate">{user.name}</span>
							<ChevronsUpDown
								className="size-4 text-muted-foreground"
								strokeWidth={1.5}
							/>
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" className="w-56">
						<DropdownMenuLabel className="truncate font-normal text-muted-foreground">
							{user.email ?? user.name}
						</DropdownMenuLabel>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={handleSignOut}>
							<LogOut strokeWidth={1.5} />
							Sign out
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
		</div>
	);
}

/** Sidebar on wide screens, a top bar with a slide-in menu on narrow ones. */
export function AppShell({
	user,
	dueCount,
	children,
}: {
	user: CurrentUser;
	dueCount: number;
	children: React.ReactNode;
}) {
	const [menuOpen, setMenuOpen] = useState(false);

	return (
		<div className="min-h-screen md:pl-[248px]">
			<aside className="fixed inset-y-0 left-0 hidden w-[248px] border-r bg-muted md:block">
				<Navigation user={user} dueCount={dueCount} />
			</aside>

			<header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4 md:hidden">
				<Link to="/" className="rounded-md focus-visible:outline-2">
					<Wordmark />
				</Link>
				<Sheet open={menuOpen} onOpenChange={setMenuOpen}>
					<SheetTrigger asChild>
						<Button variant="ghost" size="icon-lg" aria-label="Open menu">
							<Menu strokeWidth={1.5} />
						</Button>
					</SheetTrigger>
					<SheetContent side="left" className="w-[280px] gap-0 bg-muted p-0">
						<SheetTitle className="sr-only">Menu</SheetTitle>
						<SheetDescription className="sr-only">
							Navigate between your library, reviews and vocabulary
						</SheetDescription>
						<Navigation
							user={user}
							dueCount={dueCount}
							onNavigate={() => setMenuOpen(false)}
						/>
					</SheetContent>
				</Sheet>
			</header>

			<main className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-8 md:py-8">
				{children}
			</main>
		</div>
	);
}

/** Shared page header: a title, an optional line of context, and the page's actions. */
export function PageHeader({
	title,
	description,
	actions,
}: {
	title: string;
	description?: React.ReactNode;
	actions?: React.ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-end justify-between gap-4">
			<div className="flex min-w-0 flex-col gap-1">
				<h1 className="text-[28px] leading-8 font-medium text-foreground">
					{title}
				</h1>
				{description && (
					<p className="text-[14px] leading-5 text-subtle">{description}</p>
				)}
			</div>
			{actions && <div className="flex items-center gap-2">{actions}</div>}
		</div>
	);
}
