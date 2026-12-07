#!/usr/bin/env python3
"""Render an approved list of source-time keep ranges, in seconds, to MP4."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("ranges", type=Path, help="JSON array of [start, end] pairs")
    parser.add_argument("output", type=Path)
    parser.add_argument("--crop", help="Content rectangle as width:height:x:y. Default fits and pads.")
    args = parser.parse_args()
    if args.output.exists() or args.output.resolve() == args.source.resolve():
        parser.error("Choose an unused output file.")
    if args.crop and not re.fullmatch(r"[1-9]\d*:[1-9]\d*:\d+:\d+", args.crop):
        parser.error("--crop must be width:height:x:y.")
    duration = float(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "csv=p=0", str(args.source)
    ], text=True).strip())
    seconds = json.loads(args.ranges.read_text())
    if not seconds:
        parser.error("Supply at least one keep range.")
    fps = 30
    samples_per_frame = 1600
    ranges = []
    previous = 0
    for start, end in seconds:
        if not previous <= start < end <= duration:
            parser.error("Keep ranges must be ordered, disjoint and inside the source.")
        start_frame, end_frame = round(start * fps), round(end * fps)
        if start_frame >= end_frame:
            parser.error("A keep range is shorter than one output frame.")
        ranges.append((start_frame, end_frame))
        previous = end

    crop = f"crop={args.crop}," if args.crop else ""
    video = crop + ("scale=1920:1080:force_original_aspect_ratio=decrease:"
                    "force_divisible_by=2:flags=lanczos,pad=1920:1080:(ow-iw)/2:(oh-ih)/2")
    selection = "+".join(f"between(n,{start},{end-1})" for start, end in ranges)
    # First reconstruct VFR frame holds. Select both streams on the same 30 fps grid.
    video = f"[0:v]fps=30:start_time=0,select='{selection}',settb=1/30,setpts=N,{video},setsar=1[v]"
    lanes = "".join(f"[a{index}]" for index in range(len(ranges)))
    audio_input = "[0:a]aresample=48000:async=1:first_pts=0"
    audio_input += f",asplit={len(ranges)}{lanes}" if len(ranges) > 1 else "[a0]"
    graph = [video, audio_input]
    for index, (start, end) in enumerate(ranges):
        length = (end - start) * samples_per_frame
        fade = min(480, length // 4)
        graph.append(
            f"[a{index}]atrim=start_sample={start*samples_per_frame}:"
            f"end_sample={end*samples_per_frame},asetpts=PTS-STARTPTS,"
            f"afade=ss=0:ns={fade},afade=t=out:ss={length-fade}:ns={fade}[piece{index}]"
        )
    pieces = "".join(f"[piece{index}]" for index in range(len(ranges)))
    total_samples = sum(end-start for start, end in ranges) * samples_per_frame
    voice = ("highpass=f=76,afftdn=nr=8:nf=-56,"
             "equalizer=f=240:t=q:w=0.8:g=-1.6,equalizer=f=3100:t=q:w=1:g=1.8,"
             "acompressor=threshold=0.075:ratio=2.4:attack=9:release=140:knee=2.8")
    norm = "loudnorm=I=-16:TP=-1.6:LRA=5"
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="jht-render-") as temp:
        graph_file = Path(temp) / "edit.filter"
        audio_prefix = f"{pieces}concat=n={len(ranges)}:v=0:a=1,{voice},"
        pass_one = graph[1:] + [f"{audio_prefix}{norm}:print_format=json[a]"]
        graph_file.write_text(";\n".join(pass_one))
        base = ["ffmpeg", "-hide_banner", "-nostats", "-n", "-i", str(args.source),
                "-filter_complex_script", str(graph_file)]
        analysis = subprocess.run(
            base + ["-map", "[a]", "-f", "null", "-"],
            check=True, text=True, stderr=subprocess.PIPE,
        )
        levels = json.loads(analysis.stderr[analysis.stderr.rindex("{"):analysis.stderr.rindex("}")+1])
        for key, field in [("I", "input_i"), ("TP", "input_tp"), ("LRA", "input_lra"), ("thresh", "input_thresh")]:
            norm += f":measured_{key}={levels[field]}"
        norm += f":offset={levels['target_offset']}:linear=false"
        graph.append(f"{audio_prefix}{norm},aresample=48000,atrim=end_sample={total_samples}[a]")
        graph_file.write_text(";\n".join(graph))
        subprocess.run(base + [
            "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "fast",
            "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30", "-fps_mode", "cfr", "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart", str(args.output),
        ], check=True)


if __name__ == "__main__":
    main()
