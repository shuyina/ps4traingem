var ip = null;
var listUrl = "./list.json";

var PS4RTE = function (targetIp) {
  this.base = "http://" + targetIp + ":771/";

  this.GetProcessList = function (callback, failure) {
    return $.get(this.base + "list", callback).fail(failure);
  };
  this.GetProcessInfo = function (pid, callback, failure) {
    return $.get(this.base + "info?pid=" + pid, callback).fail(failure);
  };
  this.GetProcessMaps = function (pid, callback, failure) {
    return $.get(this.base + "mapping?pid=" + pid, callback).fail(failure);
  };
  this.ReadMemory = function (pid, address, length, callback, failure) {
    return $.get(this.base + "read?pid=" + pid + "&address=" + address + "&length=" + length, callback).fail(failure);
  };
  this.WriteMemory = function (pid, address, data, length, callback, failure) {
    return $.get(this.base + "write?pid=" + pid + "&address=" + address + "&data=" + data + "&length=" + length, callback).fail(failure);
  };
  this.AllocateMemory = function (pid, length, callback, failure) {
    return $.get(this.base + "alloc?pid=" + pid + "&length=" + length, callback).fail(failure);
  };
  this.FreeMemory = function (pid, address, length, callback, failure) {
    return $.get(this.base + "free?pid=" + pid + "&address=" + address + "&length=" + length, callback).fail(failure);
  };
  this.PauseProcess = function (pid, callback, failure) {
    return $.get(this.base + "pause?pid=" + pid, callback).fail(failure);
  };
  this.ResumeProcess = function (pid, callback, failure) {
    return $.get(this.base + "resume?pid=" + pid, callback).fail(failure);
  };
  this.Notify = function (messageType, message, callback, failure) {
    return $.get(this.base + "notify?messageType=" + messageType + "&message=" + btoa(message + "\x00"), callback).fail(failure);
  };
};

var ProcessList = null;
var ProcessInfo = null;
var ProcessMaps = null;
var SelectedProcess = null;
var PS4 = null;
var observer = null;

function karoGetIp() {
  var val = ($("#ip").val() || localStorage.getItem("ps4_ip") || "127.0.0.1").trim();
  localStorage.setItem("ps4_ip", val);
  return val;
}

function FailCallback() {
  if (ProcessList && typeof ProcessList.reject === "function") ProcessList.reject();
  if (ProcessInfo && typeof ProcessInfo.reject === "function") ProcessInfo.reject();
  if (ProcessMaps && typeof ProcessMaps.reject === "function") ProcessMaps.reject();
}

function GetProcessListCallback(data) { if (ProcessList) ProcessList.resolve(data); }
function GetProcessInfoCallback(data) { if (ProcessInfo) ProcessInfo.resolve(data); }
function GetProcessMapsCallback(data) { if (ProcessMaps) ProcessMaps.resolve(data); }

function HexStringToBase64(str) {
  var clean = String(str || "").replace(/[^0-9a-fA-F]/g, "");
  var result = [];
  while (clean.length >= 2) {
    result.push(parseInt(clean.substring(0, 2), 16));
    clean = clean.substring(2);
  }
  return btoa(String.fromCharCode.apply(null, new Uint8Array(result)));
}

function zeroFill(number, width, swap) {
  var s = String(number || "");
  var pad = width - s.length;
  if (pad > 0) s = new Array(pad + 1).join("0") + s;
  if (swap) {
    var pairs = s.match(/.{2}/g) || [];
    s = pairs.reverse().join("");
  }
  return s;
}

function GetNthEntry(n) {
  return (ProcessMaps && ProcessMaps[n]) ? ProcessMaps[n].start : null;
}

function FindBase() {
  if (!Array.isArray(ProcessMaps)) return null;
  var found = ProcessMaps.find(function (entry) {
    return entry.name === "executable" && entry.prot === 5;
  });
  return found ? found.start : null;
}

function FindProcess(name) {
  if (!Array.isArray(ProcessList)) return null;
  return ProcessList.find(function (p) { return p.name === name; }) || null;
}

function FillDialog(cheat, index) {
  var name = cheat.name;
  var content;
  if (cheat.type === "button") {
    content = $('<div><label class="switch"><button class="btn btn-primary" id="mod_' + index + '" type="button">' + name + "</button></label></div>");
  } else {
    content = $('<div><label class="switch"><input class="chbox" id="mod_' + index + '" type="checkbox"><span class="slider"></span></label>' + name + "</div>");
  }
  $("#mods").append(content);
}

function WriteMemory(memory, activated) {
  if (!SelectedProcess || !SelectedProcess.pid) return;
  var baseRaw = (!memory.section || memory.section === 0) ? FindBase() : GetNthEntry(memory.section);
  if (!baseRaw) return;
  var base = bigInt(baseRaw);
  var offset = bigInt(String(memory.offset || "0").replace(/^0x/i, ""), 16);
  var address = base.add(offset);
  var hex = activated ? memory.on : memory.off;
  if (!hex) return;
  var clean = String(hex).replace(/[^0-9a-fA-F]/g, "");
  if (!clean.length) return;
  var data = HexStringToBase64(clean);
  var length = Math.floor(clean.length / 2);
  PS4.WriteMemory(SelectedProcess.pid, address.toString(10), data, length);
}

function HandleMasterCode(master, cheats) {
  if (!SelectedProcess || !SelectedProcess.pid || !master || !Array.isArray(master.memory)) return;
  PS4.AllocateMemory(SelectedProcess.pid, 0x1, function (data) {
    var addr = (data && data.address) ? zeroFill(bigInt(data.address).plus(8).toString(16), 16, true) : "";
    if (addr && master.challenged !== "yes") {
      (cheats || []).forEach(function (cheat) {
        (cheat.memory || []).forEach(function (mem) {
          if (mem.on) mem.on = mem.on.replace(/\{ALLOC\}/g, addr);
        });
      });
      master.memory.forEach(function (el) {
        if (el.on) el.on = el.on.replace(/\{ALLOC\}/g, addr);
      });
    }
    master.memory.forEach(function (el) { WriteMemory(el, true); });
  });
}

function HookMod(mod, index) {
  var name = mod.name;
  var memory = mod.memory || [];
  if (mod.type === "button") {
    $("#mod_" + index).on("click", function () {
      if (!SelectedProcess || !SelectedProcess.pid) return;
      PS4.PauseProcess(SelectedProcess.pid, null, function () {
        memory.forEach(function (el) { WriteMemory(el, true); });
        PS4.ResumeProcess(SelectedProcess.pid);
        PS4.Notify(222, name + " | Enabled");
      });
    });
  } else {
    $("#mod_" + index).on("change", function () {
      var activated = this.checked;
      if (!SelectedProcess || !SelectedProcess.pid) return;
      PS4.PauseProcess(SelectedProcess.pid, null, function () {
        memory.forEach(function (el) { WriteMemory(el, activated); });
        PS4.ResumeProcess(SelectedProcess.pid);
        PS4.Notify(222, name + (activated ? " | Enabled" : " | Disabled"));
      });
    });
  }
}

function HandleTrainer(mods) {
  var good = Boolean(SelectedProcess && SelectedProcess.pid && Array.isArray(ProcessMaps) && Array.isArray(ProcessInfo));
  $("#mods").empty();
  (mods || []).forEach(function (mod, idx) {
    FillDialog(mod, idx);
    if (good) HookMod(mod, idx);
  });
  if (good) {
    $("#Message").text("Trainer Attached");
    PS4.Notify(222, "Trainer Attached");
  } else {
    $("#Message").text("Trainer Failed To Attach.");
  }
  if (typeof $.LoadingOverlay === "function") $.LoadingOverlay("hide");
  $("#trainer-dialog").modal("show");
}

function CreateCard(trainer) {
  var cardTemplate = [
    '<div class="trainer-card d-flex flex-wrap rounded m-1 bg-transparent" style="height:128px;" source="',
    trainer.url,
    '">',
    '<div style="width:130px;display:none;" class="cover-wrap"><img class="coverholder m-1 rounded lazy" onload="this.parentElement.style.display=\'block\';" onerror="this.parentElement.style.display=\'none\';" data-src="./',
    trainer.title,
    '.jpg" style="width:118px;height:118px;"></div>',
    '<div class="GInfo m-1 text-white" style="width:220px">',
    '<h5><small class="game">',
    trainer.name,
    "</small></h5>",
    '<h6><small class="cusa">',
    trainer.title,
    "</small></h6>",
    '<h6><small class="version">v',
    trainer.version,
    "</small></h6>",
    "</div></div>"
  ];
  return $(cardTemplate.join(""));
}

function ListCallback(data) {
  var games = (data && Array.isArray(data.games)) ? data.games.slice() : [];
  games.sort(function (a, b) {
    var item1 = String(a.name || "").toUpperCase();
    var item2 = String(b.name || "").toUpperCase();
    if (item1 < item2) return -1;
    if (item1 > item2) return 1;
    return 0;
  });
  games.forEach(function (trainer) {
    $("#container").append(CreateCard(trainer));
  });
  if (typeof $.LoadingOverlay === "function") $.LoadingOverlay("hide");
}

function SearchCallback() {
  var input = ($("#search-input").val() || "").toLowerCase();
  $(".trainer-card").each(function () {
    var source = $(this).find("small").eq(0).html().toLowerCase();
    $(this).removeClass("d-flex");
    if (source.indexOf(input) > -1) {
      $(this).addClass("d-flex").show();
    } else {
      $(this).hide();
    }
  });
  if (observer) observer.update();
}

function TrainerClickCallback() {
  var trainerUrl = $(this).attr("source");
  var cusa = $(this).find(".cusa").text();
  PS4 = new PS4RTE(karoGetIp());
  $("#cover").attr("data-src", "./" + cusa + ".jpg");
  if (observer) observer.load($("#cover").get(0), true);
  if (typeof $.LoadingOverlay === "function") {
    $.LoadingOverlay("show", { image: "./main_loader.gif", imageAnimation: "0.8s fadein" });
  }

  ProcessList = $.Deferred();
  ProcessInfo = $.Deferred();
  ProcessMaps = $.Deferred();
  SelectedProcess = null;

  $.get(trainerUrl, function (data) {
    var mods = data.mods || [];
    $("#game").attr("process", data.process).text(data.name);
    $("#cusa").text(data.id);
    $("#version").text("v" + data.version);
    $("#credits").text(data.credits || "");
    $("#mods").empty();

    PS4.GetProcessList(GetProcessListCallback, FailCallback);
    $.when(ProcessList).done(function (v1) {
      ProcessList = Array.isArray(v1) ? v1 : (v1 && v1[0]) || [];
      SelectedProcess = FindProcess(data.process);
      if (!SelectedProcess || !SelectedProcess.pid) {
        HandleTrainer(mods);
        return;
      }
      ProcessMaps = $.Deferred();
      ProcessInfo = $.Deferred();
      PS4.GetProcessMaps(SelectedProcess.pid, GetProcessMapsCallback, FailCallback);
      PS4.GetProcessInfo(SelectedProcess.pid, GetProcessInfoCallback, FailCallback);
      $.when(ProcessMaps, ProcessInfo).done(function (v2, v3) {
        ProcessMaps = Array.isArray(v2) ? v2 : (v2 && v2[0]) || [];
        ProcessInfo = Array.isArray(v3) ? v3 : (v3 && v3[0]) || [];
        if (data.master && Array.isArray(data.master.memory) && data.master.memory.length) {
          HandleMasterCode(data.master, mods);
        }
      }).always(function () { HandleTrainer(mods); });
    }).fail(function () { HandleTrainer(mods); });
  });
}

function GetRunningCUSA() {
  PS4 = new PS4RTE(karoGetIp());
  ProcessList = $.Deferred();
  PS4.GetProcessList(function (pl) {
    sessionStorage.WebRTE = "yes";
    WebRTEchecker();
    (Array.isArray(pl) ? pl : []).forEach(function (proc) {
      PS4.GetProcessInfo(proc.pid, function (pi) {
        var tid = (pi && pi.titleid ? String(pi.titleid) : "").trim();
        if (tid.indexOf("CUSA") === 0) {
          sessionStorage.runningCUSA = tid;
          $("#gameSTAT").html("Running Game ID: " + tid);
        }
      });
    });
  }, function () {
    sessionStorage.WebRTE = "no";
    WebRTEchecker();
  });
}

$(document).ready(function () {
  var savedIp = localStorage.getItem("ps4_ip");
  if (savedIp) $("#ip").val(savedIp);

  if (typeof $.LoadingOverlay === "function") {
    $.LoadingOverlay("show", { image: "./main_loader.gif", imageAnimation: "0.8s fadein" });
  }

  $.get(listUrl, ListCallback).then(function () {
    $("#search-input").on("keyup", SearchCallback);
    $(".trainer-card").on("click", TrainerClickCallback);
    observer = new LazyLoad({ elements_selector: ".lazy", to_webp: false });
  });

  GetRunningCUSA();
  setTimeout(function () {
    if (!sessionStorage.runningCUSA) {
      $("#gameSTAT").html('Running Game ID: <font color="#dc3545">None Running</font>');
    }
  }, 2000);
});