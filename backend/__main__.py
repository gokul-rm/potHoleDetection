import argparse
from getpass import getpass

from waitress import serve

from . import ROOT, create_app, create_user, regions
from .detector import download


def main():
    parser = argparse.ArgumentParser(description="Namma Road")
    commands = parser.add_subparsers(dest="command")
    commands.add_parser("model", help="Fetch and verify the detector")
    official = commands.add_parser("authority", help="Provision a district officer")
    official.add_argument("email")
    official.add_argument("district", choices=regions["districts"])
    official.add_argument("authority", choices=regions["authorities"])
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4000)
    parser.add_argument("--open", action="store_true", help="Open the local dashboard")
    args = parser.parse_args()
    if args.command == "model":
        download()
        print("Verified YOLO11n model.")
        return
    app = create_app()
    if args.command == "authority":
        password = getpass("New officer password (10+ characters): ")
        if password != getpass("Confirm password: "):
            parser.error("Passwords differ.")
        try:
            with app.app_context():
                create_user(args.email, password, args.district, args.authority)
        except ValueError as exc:
            parser.error(str(exc))
        print("Officer created.")
        return
    if not (ROOT / "dist/index.html").exists():
        print("API only. Run npm ci and npm run build for the dashboard.")
    print(f"Namma Road listening at http://{args.host}:{args.port}", flush=True)
    if args.open and args.host == "127.0.0.1":
        import webbrowser
        from threading import Timer

        Timer(1, webbrowser.open, args=(f"http://127.0.0.1:{args.port}",)).start()
    serve(app, host=args.host, port=args.port, max_request_body_size=11 * 1024 * 1024)


if __name__ == "__main__":
    main()
