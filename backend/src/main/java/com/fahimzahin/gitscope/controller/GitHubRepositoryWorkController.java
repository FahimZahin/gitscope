package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.RepositoryWorkHistory;
import com.fahimzahin.gitscope.service.GitHubRepositoryWorkService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/repositories")
public class GitHubRepositoryWorkController {
    private final GitHubRepositoryWorkService service;

    public GitHubRepositoryWorkController(GitHubRepositoryWorkService service) {
        this.service = service;
    }

    @GetMapping("/{owner}/{repository}/work")
    public RepositoryWorkHistory work(@PathVariable("owner") String owner, @PathVariable("repository") String repository) {
        return service.getWork(owner, repository);
    }
}
